import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import { AppError } from '@/types/api';
import { OwnerGuard } from './components/OwnerGuard';
import { UserRoleManager } from './components/UserRoleManager';
import { validateSettingValue } from './config/settingsConfig';
import { useDebounce } from './hooks/useDebounce';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { PayrollPage } from './pages/PayrollPage';
import { InstructorRatesPage } from './pages/InstructorRatesPage';
import { staffApi } from '../staff/api';
import { ownerApi } from './api';

let mockUser = {
  authUserId: 'u-1',
  email: 'owner@firstgear.in',
  role: 'OWNER',
  roles: ['OWNER'],
};

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

function setRole(role) {
  mockUser = {
    authUserId: `u-${role}`,
    email: `${role.toLowerCase()}@firstgear.in`,
    role,
    roles: [role],
  };
}

function renderWithProviders(ui, initialPath = '/owner/dashboard') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('WP9 Owner module', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setRole('OWNER');
  });

  it('opens rate history for a linked instructor outside the current page', async () => {
    vi.spyOn(ownerApi, 'listInstructors').mockResolvedValue({ items: [], totalItems: 0 });
    vi.spyOn(staffApi, 'getInstructor').mockResolvedValue({ id: 'i-42', fullName: 'Test Tutor' });
    const rates = vi.spyOn(ownerApi, 'listInstructorRates').mockResolvedValue([]);
    renderWithProviders(<InstructorRatesPage />, '/owner/rates?instructorId=i-42');
    expect(await screen.findByText(/Pay Rate History.*Test Tutor/)).toBeInTheDocument();
    expect(rates.mock.calls[0][0]).toBe('i-42');
  });

  describe('useDebounce', () => {
    it('debounces rapid value changes by 300ms', () => {
      vi.useFakeTimers();
      const { result, rerender } = renderHook(({ val }) => useDebounce(val, 300), {
        initialProps: { val: 'a' },
      });

      expect(result.current).toBe('a');
      rerender({ val: 'ab' });
      rerender({ val: 'abc' });

      act(() => {
        vi.advanceTimersByTime(299);
      });
      expect(result.current).toBe('a');

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(result.current).toBe('abc');
      vi.useRealTimers();
    });
  });

  describe('validateSettingValue', () => {
    it('validates times, numbers, GSTIN, emails, booleans, and enums', () => {
      expect(validateSettingValue('open_time', '06:00')).toBeNull();
      expect(validateSettingValue('open_time', 'banana')).not.toBeNull();
      expect(validateSettingValue('gst_rate_percent', '18')).toBeNull();
      expect(validateSettingValue('gst_rate_percent', '150')).not.toBeNull();
      expect(validateSettingValue('school_gstin', '')).toBeNull();
      expect(validateSettingValue('school_gstin', '27AAAAA0000A1Z5')).toBeNull();
      expect(validateSettingValue('school_gstin', 'BAD')).not.toBeNull();
      expect(validateSettingValue('price_includes_gst', 'true')).toBeNull();
      expect(validateSettingValue('price_includes_gst', 'yes')).not.toBeNull();
      expect(validateSettingValue('ll_check_mode', 'WARN')).toBeNull();
      expect(validateSettingValue('ll_check_mode', 'UNKNOWN')).not.toBeNull();
      expect(validateSettingValue('breakdown_alert_email', 'owner@firstgear.in')).toBeNull();
      expect(validateSettingValue('breakdown_alert_email', 'not-email')).not.toBeNull();
    });
  });

  describe('OwnerGuard role restriction', () => {
    it.each(['STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'])(
      'blocks %s from owner content and does not call dashboard API',
      (role) => {
        setRole(role);
        const spy = vi.spyOn(ownerApi, 'getDashboard');
        renderWithProviders(<OwnerDashboardPage />);
        expect(screen.getByText('Owner access required')).toBeInTheDocument();
        expect(spy).not.toHaveBeenCalled();
      },
    );

    it('renders children for OWNER', () => {
      setRole('OWNER');
      renderWithProviders(
        <OwnerGuard>
          <div>Owner Secret Panel</div>
        </OwnerGuard>,
      );
      expect(screen.getByText('Owner Secret Panel')).toBeInTheDocument();
    });
  });

  describe('OwnerDashboardPage', () => {
    it('renders billed vs cash received KPIs separately from API response', async () => {
      const zeroMetrics = {
        billedNet: '8898.31',
        gstBilled: '1601.69',
        governmentFeesBilled: '500.00',
        receivedCash: '2000.00',
        receivedCard: '1000.00',
        receivedUpi: '5000.00',
        receivedTotal: '8000.00',
        refunds: '0.00',
        netReceived: '8000.00',
        expenses: '1200.00',
        enquiries: 10,
        enquiriesConverted: 4,
        enrolments: 4,
        lessonsCompleted: 12,
        lessonsLateCancelled: 1,
        lessonsNoShow: 0,
        breakdowns: 1,
        firstTestsTaken: 2,
        firstTestsPassed: 2,
      };
      vi.spyOn(ownerApi, 'getDashboard').mockResolvedValue({
        from: '2026-12-01',
        to: '2026-12-26',
        selectedPeriod: zeroMetrics,
        today: zeroMetrics,
        thisWeek: zeroMetrics,
        thisMonth: zeroMetrics,
        incomeByCourse: [
          { courseCode: 'CAR_LICENCE', courseName: 'Car + Licence', enrolments: 1, billedNet: '8898.31' },
        ],
        incomeByType: [{ incomeType: 'COURSE_FEE', billedNet: '8898.31' }],
        totalDue: '2500.00',
        overdueAmount: '1000.00',
        topDues: [],
        conversionRatePercent: '40.0',
        firstTryPassRatePercent: '100.0',
        costByVehicle: [{ vehicleCode: 'CAR-01', totalCost: '1200.00' }],
        instructorHours: [],
      });

      renderWithProviders(<OwnerDashboardPage />);

      expect(await screen.findByText('Billed Net')).toBeInTheDocument();
      expect(screen.getByText('Government Fees')).toBeInTheDocument();
      expect(screen.getByText('Net Received')).toBeInTheDocument();
      expect(screen.getByText('40.0%')).toBeInTheDocument();
      expect(screen.getByText('100.0%')).toBeInTheDocument();
    });
  });

  describe('PayrollPage', () => {
    it('opens instructor history, searches paid records, and returns to the chosen month', async () => {
      const row = {
        id: 'p1', instructorId: 'i1', instructorName: 'Ravi Kulkarni', month: '2025-11-01',
        lessonsCount: 2, totalMinutes: 90, grossAmount: 300, netAmount: 300,
        status: 'PAID', paidOn: '2025-12-02', paymentMode: 'BANK', paymentRef: 'NEFT123',
      };
      const monthly = vi.spyOn(ownerApi, 'listPayroll').mockResolvedValue([row]);
      const history = vi.spyOn(ownerApi, 'payrollHistory').mockResolvedValue({
        items: [row], page: 0, size: 20, totalPages: 1, totalItems: 1,
      });
      renderWithProviders(<PayrollPage />, '/owner/payroll');
      fireEvent.click((await screen.findAllByRole('button', { name: 'Payroll history for Ravi Kulkarni' }))[0]);
      expect(history.mock.calls[0][0].instructorId).toBe('i1');
      expect(screen.queryByRole('button', { name: /Generate draft/ })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Show all instructors' }));
      fireEvent.change(screen.getByLabelText('Payroll status'), { target: { value: 'PAID' } });
      const search = screen.getByRole('searchbox');
      fireEvent.change(search, { target: { value: 'NE' } });
      fireEvent.change(search, { target: { value: 'NEFT' } });
      expect(history.mock.lastCall[0].q).toBeUndefined();
      await waitFor(() => expect(history.mock.lastCall[0]).toMatchObject({
        q: 'NEFT', status: 'PAID', page: 0, instructorId: undefined,
      }));
      expect((await screen.findAllByText(/BANK.*NEFT123/)).length).toBeGreaterThan(0);
      fireEvent.click(screen.getAllByRole('button', { name: 'Nov 2025' })[0]);
      expect(monthly.mock.lastCall[0]).toBe('2025-11');
      expect(screen.getByLabelText('Payroll month')).toHaveValue('2025-11');
    });

    it('does not request payroll data for staff', () => {
      setRole('STAFF');
      const monthly = vi.spyOn(ownerApi, 'listPayroll');
      const history = vi.spyOn(ownerApi, 'payrollHistory');
      renderWithProviders(<PayrollPage />, '/owner/payroll');
      expect(monthly).not.toHaveBeenCalled();
      expect(history).not.toHaveBeenCalled();
    });

    it('only approves payroll once on confirmation and keeps payment separate', async () => {
      const approve = vi.spyOn(ownerApi, 'approvePayroll').mockResolvedValue({});
      const pay = vi.spyOn(ownerApi, 'payPayroll').mockResolvedValue({});
      vi.spyOn(ownerApi, 'listPayroll').mockResolvedValue([
        {
          id: 'p-1',
          instructorId: 'i-1',
          instructorName: 'Ravi Kulkarni',
          month: '2026-12-01',
          lessonsCount: 16,
          totalMinutes: 720,
          grossAmount: '2400.00',
          additionAmount: '200.00',
          deductionAmount: '0.00',
          adjustmentNote: 'Festival bonus',
          netAmount: '2600.00',
          status: 'DRAFT',
          paidOn: null,
          paymentMode: null,
          paymentRef: null,
          version: 0,
        },
      ]);

      renderWithProviders(<PayrollPage />, '/owner/payroll');

      expect((await screen.findAllByText('Ravi Kulkarni')).length).toBeGreaterThan(0);
      expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
      fireEvent.click(screen.getAllByRole('button', { name: 'Review' })[0]);
      expect(screen.getByRole('dialog')).toHaveTextContent('Festival bonus');
      expect(approve).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Approve only' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(approve).toHaveBeenCalledExactlyOnceWith('p-1');
      expect(pay).not.toHaveBeenCalled();
    });

    it.each([
      ['DRAFT', 'Review', 'Approve & mark paid', 'approveAndPayPayroll'],
      ['APPROVED', 'Mark Paid', 'Record payment', 'payPayroll'],
    ])('records %s payroll from a single dialog and a single request', async (status, open, action, method) => {
      const row = {
        id: 'p2', instructorId: 'i2', instructorName: 'Meera Rao', month: '2026-11-01',
        totalMinutes: 120, lessonsCount: 3, grossAmount: 500, netAmount: 500, status, version: 4,
      };
      vi.spyOn(ownerApi, 'listPayroll').mockResolvedValue([row]);
      const approve = vi.spyOn(ownerApi, 'approvePayroll').mockResolvedValue({});
      const combined = vi.spyOn(ownerApi, 'approveAndPayPayroll').mockResolvedValue({});
      const payment = vi.spyOn(ownerApi, 'payPayroll').mockResolvedValue({});
      renderWithProviders(<PayrollPage />, '/owner/payroll');
      fireEvent.click((await screen.findAllByRole('button', { name: open }))[0]);
      fireEvent.change(screen.getByLabelText('Paid on'), { target: { value: '2025-12-01' } });
      fireEvent.change(screen.getByLabelText('Payment method'), { target: { value: 'UPI' } });
      fireEvent.change(screen.getByLabelText('Reference (optional)'), { target: { value: ' REF12 ' } });
      fireEvent.click(screen.getByRole('button', { name: action }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(ownerApi[method]).toHaveBeenCalledExactlyOnceWith('p2', {
        version: 4, paidOn: '2025-12-01', paymentMode: 'UPI', paymentRef: 'REF12',
      });
      expect(approve).not.toHaveBeenCalled();
      expect(combined.mock.calls.length + payment.mock.calls.length).toBe(1);
    });
  });

  describe('UserRoleManager', () => {
    it('creates a verified staff login and refreshes the list', async () => {
      const list = vi.spyOn(ownerApi, 'listAuthUsers').mockResolvedValue({
        items: [], page: 0, size: 20, totalElements: 0, totalPages: 0,
      });
      const create = vi.spyOn(ownerApi, 'createAuthUser').mockResolvedValue({ email: 'staff@example.test' });
      renderWithProviders(<UserRoleManager />, '/owner/users');
      fireEvent.click(await screen.findByRole('button', { name: 'Add User' }));
      fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: 'New Staff' } });
      fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'staff@example.test' } });
      fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'example-only' } });
      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.click(screen.getByRole('button', { name: 'Create User' }));
      await waitFor(() => expect(create).toHaveBeenCalledWith({
        fullName: 'New Staff', email: 'staff@example.test', password: 'example-only',
        role: 'STAFF', emailConfirmed: true,
      }));
      await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    });

    it('lists auth users and grants selected school role', async () => {
      vi.spyOn(ownerApi, 'listAuthUsers').mockResolvedValue({
        items: [
          {
            id: 'u-42',
            email: 'newstaff@firstgear.in',
            fullName: 'New Staff',
            emailVerified: true,
            enabled: true,
            roles: ['USER'],
          },
        ],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
      });
      const grantSpy = vi.spyOn(ownerApi, 'grantAuthUserRole').mockResolvedValue({
        id: 'u-42',
        email: 'newstaff@firstgear.in',
        fullName: 'New Staff',
        emailVerified: true,
        enabled: true,
        roles: ['STAFF', 'USER'],
      });

      renderWithProviders(<UserRoleManager />, '/owner/users');

      expect((await screen.findAllByText('newstaff@firstgear.in')).length).toBeGreaterThan(0);
      fireEvent.change(screen.getAllByLabelText('Role to assign for newstaff@firstgear.in')[0], {
        target: { value: 'INSTRUCTOR' },
      });
      fireEvent.click(screen.getAllByRole('button', { name: 'Assign Role' })[0]);

      await waitFor(() => {
        expect(grantSpy).toHaveBeenCalledWith('u-42', 'INSTRUCTOR');
      });
    });

    it('shows auth-service ADMIN required notice on 403', async () => {
      vi.spyOn(ownerApi, 'listAuthUsers').mockRejectedValue(
        new AppError({ status: 403, code: 'HTTP_403', message: 'Forbidden', source: 'auth' }),
      );

      renderWithProviders(<UserRoleManager />, '/owner/users');

      expect(await screen.findByText('auth-service ADMIN role required')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add User' })).not.toBeInTheDocument();
    });

    it('filters pending school roles and verifies unverified email', async () => {
      const listSpy = vi.spyOn(ownerApi, 'listAuthUsers').mockResolvedValue({
        items: [
          {
            id: 'u-99',
            email: 'pending@firstgear.in',
            fullName: 'Pending User',
            emailVerified: false,
            enabled: true,
            roles: ['USER'],
          },
        ],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
      });
      const verifySpy = vi.spyOn(ownerApi, 'verifyAuthUserEmail').mockResolvedValue({
        id: 'u-99',
        email: 'pending@firstgear.in',
        fullName: 'Pending User',
        emailVerified: true,
        enabled: true,
        roles: ['USER'],
      });

      renderWithProviders(<UserRoleManager />, '/owner/users');

      expect((await screen.findAllByText('Needs role')).length).toBeGreaterThan(0);
      fireEvent.click(screen.getAllByRole('button', { name: 'Verify email' })[0]);
      await waitFor(() => expect(verifySpy).toHaveBeenCalledWith('u-99'));

      fireEvent.click(screen.getByRole('button', { name: 'Pending school role' }));
      await waitFor(() =>
        expect(listSpy).toHaveBeenCalledWith(
          expect.objectContaining({ page: 0, size: 20, pendingRole: true }),
          expect.anything(),
        ),
      );
    });
  });
});
