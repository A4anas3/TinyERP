import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { parentApi } from './api';
import { ParentHomePage } from './pages/ParentHomePage';

vi.mock('./api', () => ({
  parentApi: {
    getChildren: vi.fn(),
  },
}));

describe('WP10 Parent workspace', () => {
  it('shows helpful empty state when no consented child is linked', async () => {
    vi.mocked(parentApi.getChildren).mockResolvedValueOnce([]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/parent']}>
          <ParentHomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/No linked child with active consent/i),
    ).toBeInTheDocument();
  });

  it('warns when URL asks for an unauthorized/revoked learnerId', async () => {
    vi.mocked(parentApi.getChildren).mockResolvedValueOnce([
      {
        learnerId: 'child-1',
        learnerNo: 'LRN-2026-0001',
        fullName: 'Siddharth Rao',
        status: 'ACTIVE',
        currentCourseName: 'Car Learner',
        lessonsTotal: 20,
        lessonsUsed: 5,
        lessonsRemaining: 15,
        feeDue: 2500,
        licenceStage: 'LL_ISSUED',
        llExpiresOn: '2027-06-01',
        nextTestAt: null,
        nextTestType: null,
        mockReady: false,
        mockLastScore: 65,
      },
    ]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/parent?learnerId=other-family-id']}>
          <ParentHomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Siddharth Rao')).toBeInTheDocument();
    expect(screen.getByText(/consent has been removed/i)).toBeInTheDocument();
  });
});
