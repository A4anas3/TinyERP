import { act, render, renderHook, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import type { AppRole, CurrentUser } from '@/types/auth';
import { OwnerGuard } from './components/OwnerGuard';
import { validateSettingValue } from './config/settingsConfig';
import { useDebounce } from './hooks/useDebounce';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { PayrollPage } from './pages/PayrollPage';
import { ownerApi } from './api';

let mockUser: CurrentUser | null = {
  authUserId: 'u-1',
  email: 'owner@firstgear.in',
  role: 'OWNER',
  roles: ['OWNER'],
};

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

function setRole(role: AppRole) {
  mockUser = {
    authUserId: `u-${role}`,
    email: `${role.toLowerCase()}@firstgear.in`,
    role,
    roles: [role],
  };
}

function renderWithProviders(ui: React.ReactElement, initialPath = '/owner/dashboard') {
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
    it.each<AppRole>(['STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'])(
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
    it('renders payroll rows with status badges', async () => {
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
      expect(screen.getAllByText('Approve').length).toBeGreaterThan(0);
    });
  });
});
