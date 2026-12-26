import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { instructorApi } from './api';
import { InstructorTimetablePage } from './pages/InstructorTimetablePage';

vi.mock('./api', () => ({
  instructorApi: {
    getMyTimetable: vi.fn(),
    getNotesToWrite: vi.fn(),
    startLesson: vi.fn(),
    closeLesson: vi.fn(),
    markNoShow: vi.fn(),
  },
}));

describe('WP10 Instructor workspace', () => {
  it('loads assigned timetable via /me/timetable and shows unfinished notes alert', async () => {
    vi.mocked(instructorApi.getMyTimetable).mockResolvedValueOnce([
      {
        id: 'ls-1',
        lessonNo: 'LSN-2026-000501',
        kind: 'PACKAGE',
        status: 'BOOKED',
        learnerId: 'l-1',
        learnerName: 'Ananya Nair',
        learnerPhone: '9822112233',
        courseName: 'Car + Licence',
        vehicleType: 'CAR',
        vehicleCode: 'CAR-03',
        registrationNo: 'MH12AB1234',
        lessonOn: '2026-12-26',
        fromAt: '2026-12-26T02:00:00Z',
        toAt: '2026-12-26T02:45:00Z',
        busyFromAt: '2026-12-26T01:45:00Z',
        busyToAt: '2026-12-26T02:45:00Z',
        lessonMinutes: 45,
        pickupRequired: true,
        pickupAddress: 'Baner Road, Pune',
        confirmationStatus: 'CONFIRMED',
        packageLessonNo: 4,
        packageLessonsTotal: 20,
        startKm: null,
        endKm: null,
        startedAt: null,
        endedAt: null,
        version: 1,
      },
    ]);
    vi.mocked(instructorApi.getNotesToWrite).mockResolvedValueOnce({
      items: [],
      page: 0,
      size: 1,
      totalItems: 2,
      totalPages: 2,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/instructor/timetable']}>
          <ToastProvider>
            <InstructorTimetablePage />
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Ananya Nair/)).toBeInTheDocument();
    expect(screen.getByText(/2 unfinished lesson notes waiting/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start/i })).toBeInTheDocument();
    expect(instructorApi.getMyTimetable).toHaveBeenCalledTimes(1);
  });
});
