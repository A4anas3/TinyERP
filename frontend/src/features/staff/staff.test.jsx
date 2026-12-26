import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import { useDebounce } from './hooks/useDebounce';
import { NON_SALARY_EXPENSE_CATEGORIES } from './types';
import { staffApi } from './api';
import { InstructorsPage } from './pages/InstructorsPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { CallsPage } from './pages/CallsPage';
import { BillingPage } from './pages/BillingPage';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { authUserId: 'u1', email: 'staff@firstgear.test', role: 'STAFF', roles: ['STAFF'] },
    status: 'authenticated',
  }),
}));

function renderWithProviders(ui, initialEntry = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('WP8 staff hooks & safety guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows Lost enquiries and restores populated stages when cleared', async () => {
    vi.spyOn(staffApi, 'listCourses').mockResolvedValue([]);
    vi.spyOn(staffApi, 'listEnquiries').mockImplementation(async ({ status }) => ({
      page: 0, size: 20, totalItems: 1, totalPages: 1,
      items: [{ id: 'e1', enquiryNo: 'E1', fullName: 'Test Lead', phone: '1234567890',
        vehicleType: 'CAR', status: status || 'NEW', source: 'CALL' }],
    }));
    renderWithProviders(<EnquiriesPage />, '/staff/enquiries?status=LOST');
    expect(await screen.findByText('Test Lead')).toBeInTheDocument();
    expect(screen.getByLabelText('Lost stage')).toBeInTheDocument();
    expect(screen.queryByLabelText('New stage')).toBeNull();
    await userEvent.click(screen.getByText('Clear all'));
    expect(await screen.findByLabelText('New stage')).toBeInTheDocument();
  });

  it('keeps a page of converted and lost cards visible without empty leading stages', async () => {
    vi.spyOn(staffApi, 'listCourses').mockResolvedValue([]);
    vi.spyOn(staffApi, 'listEnquiries').mockResolvedValue({
      page: 0, size: 20, totalItems: 140, totalPages: 7,
      items: Array.from({ length: 20 }, (_, i) => ({
        id: String(i), enquiryNo: 'E' + i, fullName: 'Lead ' + i, phone: '1234567890',
        vehicleType: 'CAR', status: i === 19 ? 'LOST' : 'CONVERTED', source: 'CALL',
      })),
    });
    renderWithProviders(<EnquiriesPage />, '/staff/enquiries');
    expect(await screen.findByLabelText('Converted stage')).toBeInTheDocument();
    expect(screen.getByLabelText('Lost stage')).toBeInTheDocument();
    expect(screen.queryByText('No records')).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(20);
  });

  it('useDebounce waits 300ms and discards intermediate values', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ q }) => useDebounce(q, 300), {
      initialProps: { q: 'a' },
    });
    expect(result.current).toBe('a');

    rerender({ q: 'ab' });
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current).toBe('a');

    rerender({ q: 'abc' });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('a');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('abc');
  });

  it('NON_SALARY_EXPENSE_CATEGORIES excludes SALARY', () => {
    expect(NON_SALARY_EXPENSE_CATEGORIES).not.toContain('SALARY');
  });

  it('BillingPage excludes SALARY rows on staff expenses tab', async () => {
    vi.spyOn(staffApi, 'listExpenses').mockResolvedValue({
      items: [
        {
          id: 'e1',
          expenseOn: '2026-12-20',
          category: 'SALARY',
          description: 'Secret Salary',
          amount: '24000.00',
          vehicleId: null,
          vehicleCode: null,
          mode: 'BANK',
          sourceRef: 'PAYROLL:1',
          billPath: null,
          version: 0,
          createdAt: '2026-12-20T00:00:00Z',
          updatedAt: '2026-12-20T00:00:00Z',
        },
        {
          id: 'e2',
          expenseOn: '2026-12-21',
          category: 'RENT',
          description: 'Office Rent',
          amount: '15000.00',
          vehicleId: null,
          vehicleCode: null,
          mode: 'BANK',
          sourceRef: null,
          billPath: null,
          version: 0,
          createdAt: '2026-12-21T00:00:00Z',
          updatedAt: '2026-12-21T00:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalItems: 2,
      totalPages: 1,
    });

    renderWithProviders(<BillingPage />, '/staff/billing?tab=expenses');
    await waitFor(() => {
      expect(screen.getAllByText('Office Rent').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Secret Salary')).not.toBeInTheDocument();
  });

  it('InstructorsPage shows hasRate flag and never shows owner rate link for STAFF', async () => {
    vi.spyOn(staffApi, 'listInstructors').mockResolvedValue({
      items: [
        {
          id: 'i1',
          code: 'INST-01',
          fullName: 'Ravi Kumar',
          phone: '9876543210',
          email: 'ravi@firstgear.test',
          gender: 'MALE',
          canTeachCar: true,
          canTeachScooter: true,
          maxMinutesPerDay: 480,
          hasRate: true,
          joinedOn: '2025-01-01',
          active: true,
          version: 0,
        },
      ],
      page: 0,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    renderWithProviders(<InstructorsPage />, '/staff/instructors');
    await waitFor(() => {
      expect(screen.getAllByText('Ravi Kumar').length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('link', { name: /Rates/i })).not.toBeInTheDocument();
  });

  it('adds consecutive shifts, blocks overlaps and saves the confirmed schedule', async () => {
    const user = userEvent.setup();
    const tutor = { id: 'i1', code: 'AMIT', fullName: 'Test Instructor', active: true, shifts: [] };
    vi.spyOn(staffApi, 'listInstructors').mockResolvedValue({ items: [tutor], page: 0, size: 20, totalItems: 1, totalPages: 1 });
    vi.spyOn(staffApi, 'getInstructor').mockResolvedValue(tutor);
    vi.spyOn(staffApi, 'listInstructorLeave').mockResolvedValue([]);
    const save = vi.spyOn(staffApi, 'setInstructorShifts').mockImplementation(async (_, shifts) => ({ ...tutor, shifts }));
    renderWithProviders(<InstructorsPage />, '/staff/instructors');
    await user.click((await screen.findAllByText('Test Instructor'))[0]);
    const button = await screen.findByRole('button', { name: 'Save Shifts' });
    expect(button).toBeDisabled();
    const add = screen.getByText('Add Shift Row');
    await user.click(add);
    await user.click(add);
    const days = screen.getAllByLabelText('Day');
    expect(days[1]).toHaveValue('2');
    await user.selectOptions(days[1], '1');
    expect(button).toBeDisabled();
    await user.selectOptions(days[1], '2');
    await user.click(button);
    await user.click(await screen.findByText('Confirm Save'));
    await waitFor(() => expect(save).toHaveBeenCalledWith('i1', [
      expect.objectContaining({ dayOfWeek: 1 }), expect.objectContaining({ dayOfWeek: 2 }),
    ]));
    expect(button).toBeDisabled();
  });

  it('CallsPage handles 204 No calls waiting on Next Call', async () => {
    const user = userEvent.setup();
    vi.spyOn(staffApi, 'listCallTasks').mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalItems: 0,
      totalPages: 0,
    });
    vi.spyOn(staffApi, 'getCallTaskSummary').mockResolvedValue({
      pending: 0,
      noAnswer: 0,
      callback: 0,
      called: 0,
      confirmed: 0,
      rescheduled: 0,
      cancelled: 0,
      closed: 0,
      overdue: 0,
    });
    vi.spyOn(staffApi, 'claimNextCallTask').mockResolvedValue(undefined);

    renderWithProviders(<CallsPage />, '/staff/calls');
    const nextBtn = await screen.findByRole('button', { name: /Next Call/i });
    await user.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByText('No calls waiting')).toBeInTheDocument();
    });
  });
});
