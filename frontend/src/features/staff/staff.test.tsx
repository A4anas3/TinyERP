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
import { CallsPage } from './pages/CallsPage';
import { BillingPage } from './pages/BillingPage';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { authUserId: 'u1', email: 'staff@firstgear.test', role: 'STAFF', roles: ['STAFF'] },
    status: 'authenticated',
  }),
}));

function renderWithProviders(ui: React.ReactElement, initialEntry = '/') {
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
