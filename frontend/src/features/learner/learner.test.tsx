import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { learnerApi } from './api';
import { LearnerProgressPage } from './pages/LearnerProgressPage';

vi.mock('./api', () => ({
  learnerApi: {
    getMyProgress: vi.fn(),
    listMockTests: vi.fn(),
    startMockTest: vi.fn(),
    getMockTest: vi.fn(),
    submitMockTest: vi.fn(),
    giveFeedback: vi.fn(),
  },
}));

describe('WP10 Learner workspace', () => {
  it('never renders internal staff notes on learner progress screen', async () => {
    vi.mocked(learnerApi.getMyProgress).mockResolvedValueOnce({
      learnerId: 'l-1',
      vehicleType: 'CAR',
      progressPercent: 60,
      skills: [
        {
          skillCode: 'HILL_START',
          skillName: 'Hill Start',
          sortOrder: 1,
          latestRating: 2,
          previousRating: 1,
          timesPractised: 3,
          lastPractisedOn: '2026-12-20',
          lastInstructorName: 'Sneha',
        },
      ],
      needsWork: [],
      nextFocus: 'Reverse parking',
      lastNotes: [
        {
          id: 'n-1',
          lessonId: 'ls-1',
          lessonNo: 'LSN-2026-000101',
          lessonOn: '2026-12-20',
          packageLessonNo: 8,
          vehicleType: 'CAR',
          instructorName: 'Sneha',
          status: 'WRITTEN',
          practised: 'Clutch control in slope traffic',
          overallRating: 3,
          nextFocus: 'Reverse parking',
          skills: [],
          writtenAt: '2026-12-20T10:00:00Z',
          // Simulate accidental leak from payload; UI must still strip it
          ...({ staffNote: 'SECRET INTERNAL NOTE' } as Record<string, unknown>),
        },
      ],
      classAttendance: null,
      readiness: null,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/learner/progress']}>
          <ToastProvider>
            <LearnerProgressPage />
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Hill Start')).toBeInTheDocument();
    expect(screen.getByText('Clutch control in slope traffic')).toBeInTheDocument();
    expect(screen.queryByText(/SECRET INTERNAL NOTE/i)).not.toBeInTheDocument();
  });
});
