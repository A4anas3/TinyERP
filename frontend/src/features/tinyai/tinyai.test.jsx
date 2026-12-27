import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/context/ToastContext';
import { clearTokens, registerSessionCallbacks, setDevAccessToken } from '@/services/api';
import { instructorRoutes } from '@/features/instructor/routes';
import { learnerRoutes } from '@/features/learner/routes';
import { parentRoutes } from '@/features/parent/routes';
import { staffRoutes } from '@/features/staff/routes';
import { isAppPath } from './chatActions';
import { TinyAIPage } from './TinyAIPage';
import { groupSessions } from './sessionGroups';
import { applyRunEvent, resetSavedChat } from './useTinyAiChat';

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
  ['task.progress', { step_id: 't1', title: 'Reading dues...', kind: 'tool', tool_name: 'erp_list_dues', status: 'running' }],
  ['task.progress', { step_id: 't1', title: 'Read dues', kind: 'tool', tool_name: 'erp_list_dues', status: 'completed', duration_ms: 240 }],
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
        <MemoryRouter>
          <TinyAIPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('TinyAI page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    resetSavedChat();
    localStorage.clear();
    setDevAccessToken('jwt-1');
    role = 'OWNER';
  });

  it('sends the question with the user token and shows lookups and a formatted answer', async () => {
    const calls = mockBackend();
    renderPage();
    expect((await screen.findAllByText('Online')).length).toBeGreaterThan(0);

    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'Who owes money?{Enter}');

    expect(await screen.findByText('31 learners')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('Pooja');
    await userEvent.click(screen.getByRole('button', { name: /checked records/i }));
    expect(screen.getByText('Read dues')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'x' })).not.toBeInTheDocument();
    expect(calls.start[0].body.prompt).toBe('Who owes money?');
    expect(calls.start[0].headers.Authorization).toBe('Bearer jwt-1');
    expect(calls.events[0].headers.Authorization).toBe('Bearer jwt-1');
    expect(await screen.findByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('keeps one conversation across questions and starts another with New session', async () => {
    const calls = mockBackend();
    renderPage();
    const box = screen.getByLabelText('Message TinyAI');
    await userEvent.type(box, 'one{Enter}');
    await screen.findByText('31 learners');
    await userEvent.type(box, 'two{Enter}');
    await waitFor(() => expect(screen.getAllByText('31 learners')).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: /new session/i }));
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
    await userEvent.click(screen.getByRole('button', { name: /checked records/i }));
    expect(screen.getAllByText('Read dues')).toHaveLength(1);
    expect(screen.getByText('240ms')).toBeInTheDocument();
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

  it.each([
    ['INSTRUCTOR', 'What lessons do I have today?'],
    ['LEARNER', 'When is my next lesson?'],
    ['PARENT', 'How is my child progressing?'],
  ])('suggests only own-record questions to %s', (current, question) => {
    mockBackend();
    role = current;
    renderPage();
    expect(screen.getByRole('button', { name: question })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /overdue fees|bill and receive/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Enquiries and follow-ups')).not.toBeInTheDocument();
  });

  it.each([
    ['instructor', instructorRoutes], ['learner', learnerRoutes], ['parent', parentRoutes], ['staff', staffRoutes],
  ])('has a TinyAI route in the %s workspace', async (_, routes) => {
    const route = routes.find((item) => item.path === 'tinyai');
    expect((await route.lazy()).Component).toBe(TinyAIPage);
  });

  it('opens only pages inside the app', () => {
    for (const path of ['/learner/lessons', '/parent', '/instructor/timetable', '/staff/licence?tab=tests']) {
      expect(isAppPath(path)).toBe(true);
    }
    for (const path of ['//evil.test', '/learnerx', '/login', 'https://evil.test/staff/', undefined]) {
      expect(isAppPath(path)).toBe(false);
    }
  });

  it('keeps sessions after a reload, and can search, reopen and delete them', async () => {
    mockBackend();
    const page = renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'Fees question{Enter}');
    await screen.findByText('31 learners');
    page.unmount();
    resetSavedChat();

    renderPage();
    expect(screen.getByText('What would you like to know?')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Search sessions'), 'nothing like this');
    expect(screen.getByText('No sessions match.')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Search sessions'));
    await userEvent.click(screen.getByTitle('Fees question'));
    expect(screen.getByText('31 learners')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Delete session Fees question' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText('31 learners')).not.toBeInTheDocument();
    expect(localStorage.getItem('fg:tinyai:sessions:u1')).toBe(null);
  });

  it('shows the loaded skill and task checklist', async () => {
    mockBackend({
      events: [() => sse([
        ['task.progress', { step_id: 's', kind: 'skill', tool_name: 'view_skill', title: 'Loaded skill: erp-reporting', status: 'completed', duration_ms: 12 }],
        ['task.progress', { kind: 'todos', step_id: 't', todos: [{ content: 'Read totals', activeForm: 'Reading totals', status: 'completed' }] }],
        ...ANSWER,
      ])],
    });
    renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'report{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: /loaded skill, checked records.*2 steps/i }));
    expect(screen.getByText('Loaded skill: erp-reporting')).toBeInTheDocument();
    expect(screen.getByText('Task progress 1/1')).toBeInTheDocument();
    expect(screen.getByText('Read totals')).toBeInTheDocument();
  });

  it('sends attached images with the question, and never an image alone', async () => {
    const calls = mockBackend();
    renderPage();
    const box = screen.getByLabelText('Message TinyAI');
    box.focus();
    await userEvent.paste({
      files: [new File(['x'], 'rc.png', { type: 'image/png' })],
      getData: () => '',
    });
    expect(await screen.findByText('rc.png')).toBeInTheDocument();
    await userEvent.type(box, '{Enter}');
    expect(screen.getByText('rc.png')).toBeInTheDocument();
    expect(calls.start).toHaveLength(0);

    await userEvent.type(box, 'What is this?{Enter}');
    await screen.findByText('31 learners');
    expect(calls.start[0].body.images).toEqual(['data:image/png;base64,eA==']);
    expect(screen.getByText('1 image')).toBeInTheDocument();
    expect(screen.queryByText('rc.png')).not.toBeInTheDocument();
  });

  it('refuses unsupported attachments', async () => {
    mockBackend();
    renderPage();
    screen.getByLabelText('Message TinyAI').focus();
    await userEvent.paste({ files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })], getData: () => '' });
    expect(await screen.findByText('Check the attached images')).toBeInTheDocument();
    expect(screen.queryByText('a.pdf')).not.toBeInTheDocument();
  });

  it('shows each session as generating, then done or failed, in the history', async () => {
    let feed;
    const live = () => new Response(new ReadableStream({ start: (controller) => { feed = controller; } }));
    const push = (id, type, payload = {}) =>
      feed.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ id, event_type: type, payload })}\n\n`));
    mockBackend({ events: [live, () => sse([['run.failed', { error: 'No model.' }]])] });
    renderPage();
    const box = screen.getByLabelText('Message TinyAI');
    await userEvent.type(box, 'first{Enter}');
    const today = within(await screen.findByRole('region', { name: 'Today' }));
    expect(today.getByTitle('first')).toHaveTextContent('Generating...');
    expect(screen.getByRole('status')).toHaveTextContent('Thinking...');
    expect(screen.getByTestId('answer-skeleton')).toBeInTheDocument();

    // The first answer keeps generating while another session is used.
    await waitFor(() => expect(feed).toBeDefined());
    await userEvent.click(screen.getByRole('button', { name: /new session/i }));
    await userEvent.type(box, 'second{Enter}');
    await waitFor(() => expect(today.getByTitle('second')).toHaveTextContent('Failed'));
    expect(today.getByTitle('first')).toHaveTextContent('Generating...');

    push('1', 'assistant.message', { content: 'All clear' });
    push('2', 'run.completed');
    await waitFor(() => expect(today.getByTitle('first')).toHaveTextContent(/Done · \d/));
    await userEvent.click(today.getByTitle('first'));
    expect(await screen.findByText('All clear')).toBeInTheDocument();
    expect(screen.queryByTestId('answer-skeleton')).not.toBeInTheDocument();
  });

  it('groups sessions by IST day', () => {
    const at = (id, updatedAt) => ({ id, updatedAt });
    const groups = groupSessions(
      [
        at('a', '2026-12-26T18:30:00Z'), // 00:00 IST on the 27th
        at('b', '2026-12-26T18:29:00Z'),
        at('c', '2026-12-25T18:00:00Z'),
        at('d', undefined),
      ],
      '2026-12-27',
    );
    expect(groups.map(({ label, items }) => [label, items.map((item) => item.id)])).toEqual([
      ['Today', ['a']],
      ['Yesterday', ['b']],
      ['Older', ['c', 'd']],
    ]);
  });

  it('measures the whole run from server times', () => {
    const start = applyRunEvent({ steps: [] }, { event_type: 'run.started', timestamp: 10 });
    expect(applyRunEvent(start, { event_type: 'run.completed', timestamp: 12.5 }).durationMs).toBe(2500);
  });
});

describe('TinyAI action buttons', () => {
  const actions = {
    rows: [{
      id: 'enquiry:e1', kind: 'enquiry', title: 'Asha Patil', subtitle: 'E-1',
      actions: [
        { type: 'call', label: 'Call now', phone: '9876543210' },
        { type: 'whatsapp', label: 'WhatsApp', phone: '9876543210' },
        { type: 'enquiry_contacted', label: 'Mark contacted', record_id: 'e1' },
        { type: 'enquiry_callback', label: 'Schedule callback', record_id: 'e1' },
        { type: 'navigate', label: 'Bad link', path: 'https://evil.test' },
        { type: 'delete_everything', label: 'Unknown' },
      ],
    }],
    links: [{ type: 'navigate', label: 'Open Enquiries page', path: '/staff/enquiries?followUpDue=true' }],
  };
  const events = [['assistant.message', { content: 'Call Asha Patil.', actions }], ['run.completed', {}]];

  async function ask(erpReply) {
    mockBackend({ events: [() => sse(events)] });
    const base = globalThis.fetch.getMockImplementation();
    const writes = [];
    globalThis.fetch.mockImplementation(async (input, init) => {
      if (!String(input).includes('/api/v1/')) return base(input, init);
      writes.push({ url: String(input), method: init.method, body: init.body && JSON.parse(init.body), headers: init.headers });
      return erpReply(init);
    });
    renderPage();
    await userEvent.type(screen.getByLabelText('Message TinyAI'), 'follow ups{Enter}');
    // Scoped to the thread: a toast from an earlier test can show the same name.
    await within(screen.getByRole('log')).findByText('Asha Patil');
    return writes;
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    resetSavedChat();
    localStorage.clear();
    setDevAccessToken('jwt-1');
  });

  it('links to phone, WhatsApp and ERP pages and drops anything it does not know', async () => {
    await ask(() => json({}));
    expect(screen.getByRole('link', { name: 'Call now' })).toHaveAttribute('href', 'tel:+919876543210');
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/919876543210');
    expect(screen.getByRole('link', { name: 'Open Enquiries page' })).toHaveAttribute('href', '/staff/enquiries?followUpDue=true');
    expect(screen.queryByText('Bad link')).not.toBeInTheDocument();
    expect(screen.queryByText('Unknown')).not.toBeInTheDocument();
  });

  describe('WhatsApp to an enquiry', () => {
    const whatsapp = actions.rows[0].actions[1];
    beforeEach(() => { whatsapp.record_id = 'e1'; });
    afterEach(() => { delete whatsapp.record_id; });

    async function openDialog(sendReply, delivery = 'delivered') {
      await ask(() => json({}));
      const base = globalThis.fetch.getMockImplementation();
      const sent = [];
      globalThis.fetch.mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/tinyerp/whatsapp/messages/')) return json({ status: delivery });
        if (!url.includes('/tinyerp/whatsapp/')) return base(input, init);
        sent.push({ url, body: JSON.parse(init.body) });
        return sendReply();
      });
      expect(screen.queryByRole('link', { name: 'WhatsApp' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'WhatsApp' }));
      return sent;
    }
    const confirm = () => userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    it('sends only after confirmation and shows delivery', async () => {
      const sent = await openDialog(() => json({ status: 'sent', message_id: '3EB0ABCDEF' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(sent).toHaveLength(0);
      await userEvent.click(screen.getByRole('button', { name: 'WhatsApp' }));
      await confirm();
      expect(await screen.findByText('WhatsApp: Delivered')).toBeInTheDocument();
      expect(sent).toHaveLength(1);
      expect(sent[0].url).toContain('/tinyerp/whatsapp/enquiries/e1/messages');
      expect(Object.keys(sent[0].body)).toEqual(['message']);
    });

    it('does not call a sent message delivered', async () => {
      await openDialog(() => json({ status: 'sent', message_id: '3EB0ABCDEF' }), 'sent');
      await confirm();
      expect(await screen.findByText('WhatsApp: Sent, waiting for delivery')).toBeInTheDocument();
    });

    it.each([
      ['failed', () => json({ status: 'failed', detail: 'This number is not on WhatsApp.' }), /Failed.*not on WhatsApp/],
      ['unconfirmed', () => json({ detail: 'Bad gateway' }, 502), /Not confirmed/],
    ])('shows %s without a wa.me link', async (_name, reply, text) => {
      await openDialog(reply);
      await confirm();
      expect(await screen.findByText(text)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Open in WhatsApp' })).not.toBeInTheDocument();
    });

    it('offers wa.me with the message only when the bridge is offline', async () => {
      await openDialog(() => json({ status: 'offline' }));
      expect(screen.queryByRole('link', { name: 'Open in WhatsApp' })).not.toBeInTheDocument();
      await confirm();
      expect(await screen.findByRole('link', { name: 'Open in WhatsApp' })).toHaveAttribute(
        'href', expect.stringMatching(/^https:\/\/wa\.me\/919876543210\?text=Hello%20Asha/),
      );
    });
  });

  it('writes a follow-up as the user only after confirmation', async () => {
    const writes = await ask(() => json({ id: 'f1' }, 201));
    await userEvent.click(screen.getByRole('button', { name: 'Mark contacted' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(writes).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Mark contacted' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save follow-up' }));
    expect(await screen.findByRole('button', { name: 'Contacted' })).toBeDisabled();
    expect(writes).toHaveLength(1);
    expect(writes[0].url).toContain('/api/v1/enquiries/e1/follow-ups');
    expect(writes[0].headers.Authorization).toBe('Bearer jwt-1');
    expect(writes[0].body).toMatchObject({ channel: 'CALL', note: 'Contacted.' });
    expect(writes[0].body.nextFollowUpAt).toMatch(/T10:00:00\+05:30$/);
  });

  it('schedules a callback against the current version and shows ERP errors', async () => {
    let conflict = true;
    const writes = await ask((init) => {
      if (init.method === 'GET') return json({ version: 7 });
      return conflict ? json({ code: 'CONFLICT', message: 'Record changed.' }, 409) : json({});
    });
    await userEvent.click(screen.getByRole('button', { name: 'Schedule callback' }));
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Schedule callback' });
    await userEvent.click(confirm);
    expect(await screen.findByRole('alert')).toHaveTextContent('Record changed.');
    conflict = false;
    await userEvent.click(confirm);
    expect(await screen.findByRole('button', { name: 'Callback scheduled' })).toBeDisabled();
    expect(writes.at(-1)).toMatchObject({ method: 'PATCH', body: { version: 7 } });
  });
});
