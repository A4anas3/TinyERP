import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { AppError } from '@/types/api';
import { publicFeatureApi } from './api';
import { EnrolmentSigningPage } from './pages/EnrolmentSigningPage';
import { PublicEnquiryPage } from './pages/PublicEnquiryPage';
import { SharedReportPage } from './pages/SharedReportPage';

vi.mock('./api', () => ({
  publicFeatureApi: {
    getEnrolmentForm: vi.fn(),
    signEnrolmentForm: vi.fn(),
    getSharedReport: vi.fn(),
  },
}));

describe('WP10 Public pages', () => {
  it('renders already-signed state on EnrolmentSigningPage', async () => {
    vi.mocked(publicFeatureApi.getEnrolmentForm).mockResolvedValueOnce({
      enrolmentNo: 'ENR-2026-0001',
      schoolName: 'FirstGear Driving School',
      learnerName: 'Aarav Kulkarni',
      learnerPhone: '9876543210',
      courseName: 'Car + Licence',
      vehicleType: 'CAR',
      lessonsCount: 20,
      lessonMinutes: 45,
      simulatorSessions: 4,
      includesLicenceHelp: true,
      includesTestCar: true,
      listPrice: 10500,
      discountAmount: 0,
      agreedPrice: 10500,
      formVersion: '1',
      expiresAt: '2027-01-01T10:00:00Z',
      alreadySigned: true,
    });

    render(
      <MemoryRouter initialEntries={['/enrolment-forms/tok-123']}>
        <Routes>
          <Route path="/enrolment-forms/:token" element={<EnrolmentSigningPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Already signed')).toBeInTheDocument();
    expect(screen.getByText(/ENR-2026-0001/)).toBeInTheDocument();
  });

  it('prevents submitting blank signature or unchecked terms', async () => {
    vi.mocked(publicFeatureApi.getEnrolmentForm).mockResolvedValueOnce({
      enrolmentNo: 'ENR-2026-0002',
      schoolName: 'FirstGear Driving School',
      learnerName: 'Meera Joshi',
      learnerPhone: null,
      courseName: 'Two-Wheeler',
      vehicleType: 'SCOOTER',
      lessonsCount: 10,
      lessonMinutes: 30,
      simulatorSessions: 0,
      includesLicenceHelp: false,
      includesTestCar: false,
      listPrice: 3500,
      discountAmount: 500,
      agreedPrice: 3000,
      formVersion: '1',
      expiresAt: '2030-01-01T10:00:00Z',
      alreadySigned: false,
    });

    render(
      <MemoryRouter initialEntries={['/enrolment-forms/tok-456']}>
        <Routes>
          <Route path="/enrolment-forms/:token" element={<EnrolmentSigningPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const submit = await screen.findByRole('button', { name: /Submit Signature/i });
    await userEvent.click(submit);

    await waitFor(() => {
      expect(screen.getByText(/Please confirm that you accept the enrolment terms/i)).toBeInTheDocument();
      expect(screen.getByText(/Please draw your signature before submitting/i)).toBeInTheDocument();
    });
    expect(publicFeatureApi.signEnrolmentForm).not.toHaveBeenCalled();
  });

  it('renders SharedReportPage summary metrics and table rows', async () => {
    vi.mocked(publicFeatureApi.getSharedReport).mockResolvedValueOnce({
      title: 'Monthly Revenue Summary',
      reportType: 'INCOME_BY_COURSE',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-31',
      expiresAt: '2030-01-10T00:00:00Z',
      viewCount: 7,
      data: {
        summary: {
          totalIncome: 125000,
        },
        columns: ['course', 'income'],
        rows: [
          { course: 'Car + Licence', income: 105000 },
          { course: 'Two-Wheeler', income: 20000 },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/shared-reports/rep-abc']}>
        <Routes>
          <Route path="/shared-reports/:token" element={<SharedReportPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Monthly Revenue Summary')).toBeInTheDocument();
    expect(screen.getByText('Car + Licence')).toBeInTheDocument();
    expect(screen.getByText(/7 views/i)).toBeInTheDocument();
  });

  it('handles expired or revoked shared report gracefully', async () => {
    vi.mocked(publicFeatureApi.getSharedReport).mockRejectedValueOnce(
      new AppError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Shared report has expired or been revoked',
        source: 'school',
      }),
    );

    render(
      <MemoryRouter initialEntries={['/shared-reports/expired-token']}>
        <Routes>
          <Route path="/shared-reports/:token" element={<SharedReportPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Shared report unavailable')).toBeInTheDocument();
  });

  it('renders honest public enquiry helper without calling protected staff endpoint', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <PublicEnquiryPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/Direct online submission is currently unavailable/i),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Full Name/i), 'Rohan Deshmukh');
    await userEvent.type(screen.getByLabelText(/Phone Number/i), '9822001122');
    await userEvent.click(screen.getByRole('button', { name: /Prepare Enquiry Summary/i }));
    expect(await screen.findByText(/FirstGear Driving School Enquiry/)).toBeInTheDocument();
  });
});
