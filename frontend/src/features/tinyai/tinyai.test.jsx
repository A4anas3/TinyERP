import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/context/ToastContext';
import { clearTokens, registerSessionCallbacks, setDevAccessToken } from '@/services/api';
import { TinyAIPage } from './TinyAIPage';
import { resetSavedChat } from './useTinyAiChat';

let role = 'OWNER';
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { authUserId: 'u1', role, email: 'u@example.test' } }),
}));

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sse = (events, firstId = 1) =>
  new Response(
    events
      .map(([type, payload], i) => {
        const id = String(firstId + i);
        return `id: ${id}\nevent: ${type}\ndata: ${JSON.stringify({ id, event_type: type, payload })}\n\n`;
      })
      .join(''),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );

const ANSWER = [
  ['run.started', {}],
  ['task.progress', { step_id: 't1', title: 'Reading dues...', status: 'running' }],
  ['task.progress', { step_id: 't1', title: 'Read dues', status: 'completed' }],
  ['assistant.message', { content: '**31 learners** owe fees.\n\n| Learner | Due |\n|---|---|\n| Pooja | ₹11,000 |\n\n![x](http://evil.test/p.png)' }],
  ['run.completed', {}],
];

function mockBackend({ start = () => json({ run_id: 'r1' }, 202), events = [() => sse(ANSWER)] } = {}) {
  const calls = { start: [], events: [], cancel: 0 };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/health')) return json({ status: 'ok', dependencies: { erp: 'up', llm: 'up' } });
    if (url.endsWith('/cancel')) {
      calls.cancel += 1;
      return json({ cancelled: true });
    }
    if (url.includes('/events')) {
      calls.events.push({ url, headers: init.headers });
      return events[Math.min(calls.events.length, events.length) - 1](init);
    }
    calls.start.push({ url, body: JSON.parse(init.body), headers: init.headers });
    return start();
  });
  return calls;
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <TinyAIPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('TinyAI page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    resetSavedChat();
    setDevAccessToken('jwt-1');
    role = 'OWNER';
  });

  it('sends the question with the user token and shows lookups and a formatted answer', async () => {
    const calls = mockBackend();
    renderPage();
    expect(await screen.findByText('Online')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'Who owes money?{Enter}');

    expect(await screen.findByText('31 learners')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('Pooja');
    expect(screen.getByText('Read dues')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'x' })).not.toBeInTheDocument();
    expect(calls.start[0].body.prompt).toBe('Who owes money?');
    expect(calls.start[0].headers.Authorization).toBe('Bearer jwt-1');
    expect(calls.events[0].headers.Authorization).toBe('Bearer jwt-1');
    expect(await screen.findByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('keeps one conversation across questions and starts another with New chat', async () => {
    const calls = mockBackend();
    renderPage();
    const box = screen.getByLabelText('Message TinyAI');
    await userEvent.type(box, 'one{Enter}');
    await screen.findByText('31 learners');
    await userEvent.type(box, 'two{Enter}');
    await waitFor(() => expect(screen.getAllByText('31 learners')).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: /new chat/i }));
    expect(screen.getByText('What would you like to know?')).toBeInTheDocument();
    await userEvent.type(box, 'three{Enter}');
    await waitFor(() => expect(calls.start).toHaveLength(3));

    const [one, two, three] = calls.start.map((call) => call.body);
    expect(two.conversation_id).toBe(one.conversation_id);
    expect(two.submission_id).not.toBe(one.submission_id);
    expect(three.conversation_id).not.toBe(one.conversation_id);
  });

  it('resumes a dropped stream after the last received event', async () => {
    const calls = mockBackend({
      events: [() => sse(ANSWER.slice(0, 2)), () => sse(ANSWER.slice(2), 3)],
    });
    renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'dues{Enter}');
    expect(await screen.findByText('31 learners', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(calls.events[1].url).toContain('last_event_id=2');
    expect(screen.getAllByText('Read dues')).toHaveLength(1);
  });

  it('shows a failed run and can retry it', async () => {
    const calls = mockBackend({
      events: [() => sse([['run.failed', { error: 'The language model is not available.' }]]), () => sse(ANSWER)],
    });
    renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'dues{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('language model is not available');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('31 learners')).toBeInTheDocument();
    expect(calls.start[1].body.prompt).toBe('dues');
  });

  it('shows a TinyAI sign-in problem without ending the ERP session', async () => {
    const onForceLogout = vi.fn();
    const unregister = registerSessionCallbacks({ onForceLogout });
    mockBackend({ start: () => json({ detail: 'Invalid token issuer' }, 401) });
    renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'dues{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid token issuer');
    expect(onForceLogout).not.toHaveBeenCalled();
    unregister();
  });

  it('stops a running answer and reconnects to it after leaving the page', async () => {
    const hang = ({ signal }) =>
      new Response(
        new ReadableStream({
          start(controller) {
            signal.addEventListener('abort', () => controller.error(new Error('aborted')));
          },
        }),
      );
    const calls = mockBackend({ events: [hang, () => sse(ANSWER)] });
    const page = renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'dues{Enter}');
    await waitFor(() => expect(calls.events).toHaveLength(1));
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(calls.cancel).toBe(1);

    page.unmount();
    renderPage();
    expect(await screen.findByText('31 learners')).toBeInTheDocument();
    expect(calls.start).toHaveLength(1);
  });

  it('picks the answer up again when the user left before the run had started', async () => {
    let release;
    const slow = new Promise((resolve) => {
      release = () => resolve(json({ run_id: 'r1' }, 202));
    });
    let first = true;
    const calls = mockBackend({
      start: () => {
        if (!first) return json({ run_id: 'r1' }, 202);
        first = false;
        return slow;
      },
    });
    const page = renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'dues{Enter}');
    await waitFor(() => expect(calls.start).toHaveLength(1));
    page.unmount();
    release();

    renderPage();
    expect(await screen.findByText('31 learners')).toBeInTheDocument();
    expect(calls.start[1].body).toEqual(calls.start[0].body);
  });

  it('suggests income questions to the owner only', () => {
    mockBackend();
    const page = renderPage();
    expect(screen.getByRole('button', { name: /bill and receive/i })).toBeInTheDocument();
    page.unmount();
    role = 'STAFF';
    renderPage();
    expect(screen.queryByRole('button', { name: /bill and receive/i })).not.toBeInTheDocument();
  });
});
