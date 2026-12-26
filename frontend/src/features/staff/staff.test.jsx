import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import { fileService } from '@/services/files';
import { useDebounce } from './hooks/useDebounce';
import { NON_SALARY_EXPENSE_CATEGORIES } from './types';
import { staffApi } from './api';
import { InstructorsPage } from './pages/InstructorsPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { LicencePage } from './pages/LicencePage';
import { TrainingPage } from './pages/TrainingPage';
import { SchedulingPage } from './pages/SchedulingPage';
import { LicenceCaseDetailPage } from './pages/LicenceCaseDetailPage';
import { LearnerDetailPage } from './pages/LearnerDetailPage';
import { VehiclesPage } from './pages/VehiclesPage';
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

  it('shows filtered enquiries in the list and refreshes the status when cleared', async () => {
    vi.spyOn(staffApi, 'listCourses').mockResolvedValue([]);
    vi.spyOn(staffApi, 'listEnquiries').mockImplementation(async ({ status }) => ({
      page: 0, size: 20, totalItems: 1, totalPages: 1,
      items: [{ id: 'e1', enquiryNo: 'E1', fullName: 'Test Lead', phone: '1234567890',
        vehicleType: 'CAR', status: status || 'NEW', source: 'CALL' }],
    }));
    renderWithProviders(<EnquiriesPage />, '/staff/enquiries?status=LOST');
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Test Lead')).toBeInTheDocument();
    expect(table.getByText('Lost')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Switch view' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Clear all'));
    expect(await table.findByText('New')).toBeInTheDocument();
  });

  it('shows the whole enquiry page and groups only those rows by status', async () => {
    vi.spyOn(staffApi, 'listCourses').mockResolvedValue([]);
    vi.spyOn(staffApi, 'listEnquiries').mockResolvedValue({
      page: 0, size: 20, totalItems: 140, totalPages: 7,
      items: Array.from({ length: 20 }, (_, i) => ({
        id: String(i), enquiryNo: 'E' + i, fullName: 'Lead ' + i, phone: '1234567890',
        vehicleType: 'CAR', status: i === 19 ? 'LOST' : 'CONVERTED', source: 'CALL',
      })),
    });
    renderWithProviders(<EnquiriesPage />, '/staff/enquiries');
    const table = within(await screen.findByRole('table'));
    expect(table.getAllByText(/^Lead /)).toHaveLength(20);
    expect(screen.getByText('Page 1 / 7')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Group by'), 'status');
    expect(table.getByText('(19 this page)')).toBeInTheDocument();
    expect(table.getByText('(1 this page)')).toBeInTheDocument();
  });

  it('shows booked tests and missing documents alongside licence stages', async () => {
    vi.spyOn(staffApi, 'listLicenceCases').mockResolvedValue({
      page: 0, size: 50, totalItems: 2, totalPages: 1,
      items: [
        { id: 'c1', learnerName: 'Amar', stage: 'LL_TEST_BOOKED', llTestAt: '2026-12-28T05:30:00Z' },
        { id: 'c2', learnerName: 'Diya', stage: 'DOCS_PENDING', missingDocuments: ['ADDRESS_PROOF'] },
      ],
    });
    renderWithProviders(<LicencePage />, '/staff/licence');
    const table = within(await screen.findByRole('table'));
    expect(screen.queryByRole('group', { name: 'Switch view' })).not.toBeInTheDocument();
    expect(table.getByText('LL test booked')).toBeInTheDocument();
    expect(table.getByText(/28 Dec 2026/)).toHaveAttribute('datetime', '2026-12-28T05:30:00Z');
    expect(table.getByText('Collect Address Proof')).toBeInTheDocument();
    expect(table.queryByText('LL expiry')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await userEvent.click(screen.getByLabelText('Show licence dates'));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(table.getByRole('button', { name: 'LL expiry' })).toBeInTheDocument();
  });

  it('uploads and verifies documents in the licence case, then refreshes its stage', async () => {
    const user = userEvent.setup();
    let documents = [];
    let verified = false;
    vi.spyOn(staffApi, 'getLicenceCase').mockImplementation(async () => ({
      learnerId: 'learner-7', learnerName: 'Amar', vehicleType: 'CAR',
      stage: verified ? 'DOCS_COLLECTED' : 'DOCS_PENDING',
      missingDocuments: verified ? [] : ['AGE_PROOF'],
    }));
    vi.spyOn(staffApi, 'listGovernmentFees').mockResolvedValue([]);
    const list = vi.spyOn(staffApi, 'listLearnerDocuments').mockImplementation(async () => documents);
    vi.spyOn(fileService, 'uploadFile').mockResolvedValue({ filePath: 'learner-docs/age.pdf' });
    const save = vi.spyOn(staffApi, 'addLearnerDocument').mockImplementation(async (_, doc) => {
      documents = [{ ...doc, id: 'd1', status: 'UPLOADED', downloadUrl: '/age.pdf' }];
    });
    const verify = vi.spyOn(staffApi, 'verifyDocument').mockImplementation(async () => {
      verified = true;
      documents = [{ ...documents[0], status: 'VERIFIED' }];
    });

    renderWithProviders(
      <Routes><Route path="/staff/licence/:id" element={<LicenceCaseDetailPage />} /></Routes>,
      '/staff/licence/case-1',
    );
    const button = await screen.findByRole('button', { name: 'Docs' });
    expect(list).not.toHaveBeenCalled();
    await user.click(button);
    expect(await screen.findByText('No documents uploaded')).toBeInTheDocument();
    expect(list.mock.calls[0][0]).toBe('learner-7');
    await user.click(screen.getByRole('button', { name: 'Upload Document' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('combobox', { name: /Document Type/ })).toHaveValue('AGE_PROOF');
    await user.upload(dialog.querySelector('input[type="file"]'), new File(['test'], 'age.pdf', { type: 'application/pdf' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save Document' }));
    expect(await screen.findByRole('link', { name: 'Preview' })).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith('learner-7', expect.objectContaining({ docType: 'AGE_PROOF', fileName: 'age.pdf' }));
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Verified')).toBeInTheDocument();
    expect(verify).toHaveBeenCalledWith('d1');
    const stages = within(screen.getByRole('list', { name: 'Record status' }));
    await waitFor(() => expect(stages.getByText('Docs Collected')).toHaveAttribute('aria-current', 'step'));
    expect(screen.queryByText(/Awaiting verification/)).not.toBeInTheDocument();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('age.pdf')).toBeNull();
  });

  describe('daily calendar', () => {
    const at = time => `2026-12-30T${time}:00+05:30`;
    const lesson = {
      id: 'lesson-1', lessonNo: 'LSN-001', kind: 'PACKAGE', status: 'BOOKED', confirmationStatus: 'PENDING',
      learnerName: 'Tejas', instructorId: 'i1', instructorName: 'Rajesh', vehicleId: 'v1', vehicleCode: 'CAR-01',
      fromAt: at('13:00'), toAt: at('13:45'),
    };
    const day = {
      date: '2026-12-30',
      lessons: [
        lesson,
        { ...lesson, id: 'lesson-2', lessonNo: 'LSN-002', learnerName: 'Sneha', status: 'CANCELLED',
          fromAt: at('10:00'), toAt: at('11:00') },
        { ...lesson, id: 'lesson-3', lessonNo: 'LSN-003', learnerName: 'Kavya', confirmationStatus: 'CONFIRMED',
          instructorId: 'i2', instructorName: 'Sunita', fromAt: at('12:00'), toAt: at('12:30') },
      ],
      leaves: [{ id: 'leave-1', instructorName: 'Asha', leaveType: 'LEAVE', note: 'Personal leave', fromAt: at('07:00'), toAt: at('12:00') }],
      vehicleBlocks: [{ id: 'block-1', vehicleCode: 'CAR-02', reason: 'Repair', fromAt: at('08:00'), untilAt: at('10:00') }],
      holds: [{ id: 'hold-1', personType: 'LEARNER', reason: 'Theory class', fromAt: at('16:00'), toAt: at('17:00') }],
    };

    function showDay() {
      const load = vi.spyOn(staffApi, 'getTimetable').mockResolvedValue(day);
      renderWithProviders(<SchedulingPage />, '/staff/scheduling?date=2026-12-30');
      return load;
    }

    it('separates cancellations from pending lessons and opens the selected booking', async () => {
      const getLesson = vi.spyOn(staffApi, 'getLesson').mockResolvedValue(lesson);
      showDay();
      const row = within(await screen.findByRole('region', { name: 'Rajesh' }));
      expect(row.getByText('1 lesson · 1 cancelled')).toBeInTheDocument();
      const [cancelled, pending] = row.getAllByRole('button');
      expect(cancelled).toHaveTextContent('Sneha');
      expect(cancelled).not.toHaveTextContent('Pending');
      expect(pending).toHaveTextContent(/1:00 pm.*1:45 pm/i);
      expect(pending).toHaveTextContent('Booked');
      expect(pending).toHaveTextContent('Pending');
      await userEvent.click(screen.getByRole('button', { name: 'Pending 1' }));
      expect(screen.queryByText('Sneha')).toBeNull();
      expect(screen.queryByText('Kavya')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: /Tejas/ }));
      expect(await screen.findByRole('dialog', { name: /LSN-001.*Tejas/ })).toBeInTheDocument();
      expect(getLesson.mock.lastCall[0]).toBe(lesson.id);
    });

    it('groups by vehicle, switches to a chronological agenda and keeps holds visible', async () => {
      const load = showDay();
      expect(await screen.findByText('Personal leave')).toBeInTheDocument();
      expect(screen.queryByText('Repair')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Vehicle' }));
      expect(screen.queryByText('Personal leave')).toBeNull();
      expect(screen.getByText('Repair')).toBeInTheDocument();
      const car = within(screen.getByRole('region', { name: 'CAR-01' }));
      expect(car.getAllByRole('button')).toHaveLength(3);
      await userEvent.click(screen.getByRole('button', { name: 'Agenda' }));
      const agenda = within(screen.getByRole('list', { name: 'Daily agenda' }));
      expect(agenda.getAllByRole('listitem').map(item => item.textContent)).toEqual([
        expect.stringContaining('Repair'), expect.stringContaining('Sneha'), expect.stringContaining('Kavya'),
        expect.stringContaining('Tejas'), expect.stringContaining('Theory class'),
      ]);
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('filters this day locally by lesson number and clears an empty search', async () => {
      const load = showDay();
      const input = await screen.findByRole('searchbox', { name: /Search this day/ });
      await userEvent.type(input, 'lsn-003');
      expect(screen.getByText('Sneha')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Sneha')).toBeNull());
      expect(screen.getByText('Kavya')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'All events 1' })).toBeInTheDocument();
      await userEvent.type(input, 'x');
      await userEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
      expect(input).toHaveValue('');
      expect(screen.getByText('Sneha')).toBeInTheDocument();
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('filters from the status menu and clears the filter when picking another date', async () => {
      const load = showDay();
      await userEvent.click(await screen.findByRole('button', { name: /Filter by status/ }));
      await userEvent.click(await screen.findByRole('menuitemradio', { name: /On leave/ }));
      expect(screen.getByText('Personal leave')).toBeInTheDocument();
      expect(screen.queryByText('Tejas')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: /Pick date/ }));
      load.mockResolvedValue({ ...day, date: '2026-12-29' });
      const picker = within(await screen.findByRole('dialog'));
      await userEvent.click(picker.getByRole('button', { name: /December 29th, 2026/ }));
      expect(await screen.findByText('Tejas')).toBeInTheDocument();
      expect(load.mock.lastCall[0]).toBe('2026-12-29');
    });

    it('keeps date navigation available while a day fails and retries the chosen date', async () => {
      const load = showDay();
      await screen.findByText('Tejas');
      load.mockRejectedValueOnce(new Error('Day unavailable'))
        .mockResolvedValue({ date: '2026-12-31', lessons: [], leaves: [], vehicleBlocks: [], holds: [] });
      await userEvent.click(screen.getByRole('button', { name: 'Next day' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Day unavailable');
      expect(screen.getByRole('button', { name: /Pick date.*31 December/ })).toBeInTheDocument();
      expect(screen.queryByText('Tejas')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByText('Nothing scheduled for this day')).toBeInTheDocument();
      expect(load.mock.calls.map(([date]) => date)).toEqual(['2026-12-30', '2026-12-31', '2026-12-31']);
    });
  });

  describe('lesson slot finder', () => {
    const pkg = {
      id: 'p1', status: 'ACTIVE', learnerId: 'l1', learnerName: 'Asha', learnerPhone: '9999900001',
      courseName: 'Car course', vehicleType: 'CAR', lessonMinutes: 45, lessonsLeftToBook: 4, lessonsTotal: 20,
    };
    const match = { instructorId: 'i2', instructorName: 'Neha', woman: true, vehicleId: 'v2', vehicleCode: 'CAR-02' };
    const slots = Array.from({ length: 46 }, (_, i) => ({
      fromAt: new Date(Date.parse('2026-12-28T00:45:00Z') + i * 900000).toISOString(),
      options: [{ instructorId: 'i1', instructorName: 'Amit', vehicleId: 'v1', vehicleCode: 'CAR-01' }, match],
    }));

    function showFinder(overrides = {}) {
      vi.setSystemTime(new Date('2026-12-27T04:00:00Z'));
      vi.spyOn(staffApi, 'listInstructors').mockResolvedValue({ items: [
        { id: 'i1', fullName: 'Amit', code: 'A', gender: 'MALE', canTeachCar: true },
        { id: 'i2', fullName: 'Neha', code: 'N', gender: 'FEMALE', canTeachCar: true },
      ] });
      vi.spyOn(staffApi, 'getPackage').mockResolvedValue({ ...pkg, ...overrides });
      vi.spyOn(staffApi, 'schedulingRequests').mockResolvedValue([]);
      const find = vi.spyOn(staffApi, 'findSlots').mockResolvedValue(slots);
      renderWithProviders(<SchedulingPage />, '/staff/scheduling?tab=slots&packageId=p1');
      return find;
    }

    it('shows times beyond the old 30-slot limit and books the selected instructor after review', async () => {
      const book = vi.spyOn(staffApi, 'bookLesson').mockResolvedValue({ lesson: { lessonNo: 'L1' } });
      const find = showFinder();
      await screen.findByText('46 free');
      await userEvent.selectOptions(screen.getByLabelText('Instructor'), 'i2');
      expect(find.mock.lastCall[0]).toMatchObject({ instructorId: 'i2', from: '2026-12-27', to: '2027-01-02' });
      await userEvent.click(await screen.findByRole('button', { name: 'Evening' }));
      await userEvent.click(screen.getByRole('button', { name: /05:30 pm/i }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByText(/CAR-02.*Neha/)).toBeInTheDocument();
      expect(dialog.queryByRole('checkbox')).toBeNull();
      expect(book).not.toHaveBeenCalled();
      await userEvent.click(dialog.getByRole('button', { name: /Learner agreed/ }));
      await waitFor(() => expect(book.mock.lastCall[0]).toMatchObject({
        packageId: 'p1', instructorId: 'i2', vehicleId: 'v2', fromAt: slots[45].fromAt, acceptExtraCharge: false,
      }));
    });

    it('keeps the learner preference and requests explicit consent for extra lessons', async () => {
      const find = showFinder({ wantsWomanInstructor: true, lessonsLeftToBook: 0, extraLessonPrice: 450 });
      await userEvent.click(await screen.findByRole('button', { name: /06:15 am/i }));
      expect(find.mock.lastCall[0].womanOnly).toBe(true);
      const dialog = within(screen.getByRole('dialog'));
      expect(dialog.getByText(/CAR-02.*Neha/)).toBeInTheDocument();
      const save = dialog.getByRole('button', { name: /Learner agreed/ });
      expect(save).toBeDisabled();
      await userEvent.click(dialog.getByRole('checkbox', { name: /450/ }));
      expect(save).toBeEnabled();
    });

    it('searches beyond the first package page and applies both calendar endpoints together', async () => {
      const list = vi.spyOn(staffApi, 'listPackages').mockImplementation(async ({ page }) => ({
        items: page ? [{ ...pkg, id: 'p2', learnerName: 'Maya Rao' }] : [pkg], totalPages: 2,
      }));
      const find = showFinder();
      await screen.findByText('46 free');
      await userEvent.click(screen.getByRole('button', { name: /Choose dates/ }));
      const calendar = within(await screen.findByRole('dialog'));
      await userEvent.click(calendar.getByText('28'));
      expect(find).toHaveBeenCalledTimes(1);
      await userEvent.click(calendar.getByText('31'));
      expect(find.mock.lastCall[0]).toMatchObject({ from: '2026-12-28', to: '2026-12-31' });
      await userEvent.click(screen.getByLabelText('Learner & course'));
      await userEvent.type(await screen.findByRole('searchbox'), 'Maya');
      await waitFor(() => expect(screen.queryByRole('button', { name: /Asha.*99999/ })).toBeNull());
      expect(list).toHaveBeenCalledTimes(2);
      await userEvent.click(screen.getByRole('button', { name: /Maya Rao/ }));
      expect(staffApi.getPackage.mock.lastCall[0]).toBe('p2');
    });

    it('supports date shortcuts, shifting ranges, and instructor-specific multi-day previews', async () => {
      const preview = vi.spyOn(staffApi, 'previewLessonPlan').mockResolvedValue({ days: [] });
      const find = showFinder();
      await screen.findByText('46 free');
      await userEvent.click(screen.getByRole('button', { name: /Choose dates/ }));
      await userEvent.click(await screen.findByRole('button', { name: 'Tomorrow' }));
      expect(find.mock.lastCall[0]).toMatchObject({ from: '2026-12-28', to: '2026-12-28' });
      await userEvent.click(screen.getByRole('button', { name: 'Next dates' }));
      expect(find.mock.lastCall[0]).toMatchObject({ from: '2026-12-29', to: '2026-12-29' });
      await userEvent.selectOptions(screen.getByLabelText('Instructor'), 'i2');
      await userEvent.click(screen.getByRole('button', { name: 'Plan multiple lessons' }));
      await userEvent.click(screen.getByRole('button', { name: /Choose dates/ }));
      await userEvent.click(await screen.findByRole('button', { name: 'Next 7 days' }));
      await userEvent.click(screen.getByRole('button', { name: 'Check 7 days' }));
      await waitFor(() => expect(preview.mock.lastCall[0]).toMatchObject({
        packageId: 'p1', startOn: '2026-12-27', instructorId: 'i2', count: 7,
      }));
    });
  });

  describe('RTO test booking', () => {
    const issued = {
      stage: 'LL_ISSUED', llIssuedOn: '2026-12-26', dlEligibleOn: '2027-01-25', llExpiresOn: '2027-06-26',
    };

    async function openBooking(licenceCase) {
      vi.setSystemTime(new Date('2026-12-26T17:00:00Z')); // 10:30 pm IST
      vi.spyOn(staffApi, 'getLicenceCase').mockResolvedValue({
        learnerId: 'learner-7', learnerName: 'Amar', vehicleType: 'CAR', ...licenceCase,
      });
      vi.spyOn(staffApi, 'listGovernmentFees').mockResolvedValue([]);
      const book = vi.spyOn(staffApi, 'bookRtoTest').mockResolvedValue({ testType: 'DRIVING' });
      renderWithProviders(
        <Routes><Route path="/staff/licence/:id" element={<LicenceCaseDetailPage />} /></Routes>,
        '/staff/licence/case-1',
      );
      await userEvent.click(await screen.findByRole('button', { name: 'Book RTO Test' }));
      const dialog = within(await screen.findByRole('dialog'));
      const slot = dialog.getByLabelText(/Slot \(IST\)/);
      const setSlot = value => fireEvent.change(slot, { target: { value } });
      return { book, dialog, slot, setSlot, submit: dialog.getByRole('button', { name: 'Book Test' }) };
    }

    it('explains the wait before submission and accepts the first eligible day in IST', async () => {
      const { book, dialog, slot, setSlot, submit } = await openBooking(issued);
      expect(dialog.getByLabelText('Test Type')).toHaveValue('DRIVING');
      expect(slot).toHaveAttribute('min', '2027-01-25T00:00');
      expect(slot).toHaveAttribute('max', '2027-06-26T23:59');
      expect(slot).toHaveAccessibleDescription(/25 Jan 2027.*30 days/);
      setSlot('2026-12-26T23:13');
      expect(dialog.getByRole('alert')).toHaveTextContent(/Choose 25 Jan 2027 or later.*30 days.*26 Dec 2026/);
      expect(slot).toHaveAttribute('aria-invalid', 'true');
      expect(submit).toBeDisabled();
      expect(book).not.toHaveBeenCalled();
      setSlot('2027-01-25T00:00');
      expect(dialog.queryByRole('alert')).toBeNull();
      expect(submit).toBeEnabled();
      await userEvent.click(submit);
      await waitFor(() => expect(book).toHaveBeenCalledWith('case-1', expect.objectContaining({
        testType: 'DRIVING', slotAt: '2027-01-25T00:00:00+05:30',
      })));
    });

    it('uses the case dates for retests and keeps the last valid day selectable', async () => {
      const { dialog, slot, setSlot, submit } = await openBooking({
        ...issued, stage: 'RETEST_NEEDED', dlEligibleOn: '2027-02-04',
      });
      expect(slot).toHaveAccessibleDescription(/04 Feb 2027.*40 days/);
      setSlot('2027-06-27T00:00');
      expect(dialog.getByRole('alert')).toHaveTextContent(/26 Jun 2027 or earlier/);
      expect(submit).toBeDisabled();
      setSlot('2027-06-26T23:59');
      expect(submit).toBeEnabled();
      await userEvent.selectOptions(dialog.getByLabelText('Test Type'), 'LEARNER_LICENCE');
      expect(slot).not.toHaveAttribute('max');
      setSlot('2026-12-26T22:30');
      expect(dialog.getByRole('alert')).toHaveTextContent(/future date and time/);
      expect(submit).toBeDisabled();
      setSlot('2026-12-26T22:31');
      expect(submit).toBeEnabled();
    });

    it('refreshes changed eligibility dates and explains the new date without a trace ID', async () => {
      const { book, dialog, setSlot, submit } = await openBooking(issued);
      staffApi.getLicenceCase.mockResolvedValue({ ...issued, dlEligibleOn: '2027-01-29' });
      book.mockRejectedValueOnce({ code: 'TEST_TOO_EARLY', message: 'Booking failed', traceId: 'trace-id' });
      setSlot('2027-01-25T10:00');
      await userEvent.click(submit);
      await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent(/Choose 29 Jan 2027 or later/));
      expect(dialog.queryByText(/trace-id/)).toBeNull();
      expect(submit).toBeDisabled();
      setSlot('2027-01-29T10:00');
      await waitFor(() => expect(dialog.queryByRole('alert')).toBeNull());
      expect(submit).toBeEnabled();
    });
  });

  it('still allows rejection with a reason from the learner Documents tab', async () => {
    const user = userEvent.setup();
    vi.spyOn(staffApi, 'getLearner').mockResolvedValue({ id: 'l2', fullName: 'Diya' });
    vi.spyOn(staffApi, 'listLearnerDocuments').mockResolvedValue([
      { id: 'd2', docType: 'PHOTO', status: 'UPLOADED', fileName: 'photo.png' },
    ]);
    const reject = vi.spyOn(staffApi, 'rejectDocument').mockResolvedValue({});
    renderWithProviders(
      <Routes><Route path="/staff/learners/:id" element={<LearnerDetailPage />} /></Routes>,
      '/staff/learners/l2?tab=documents',
    );
    await user.click(await screen.findByRole('button', { name: 'Reject' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Photo is blurry');
    await user.click(dialog.getByRole('button', { name: 'Reject Document' }));
    await waitFor(() => expect(reject).toHaveBeenCalledWith('d2', 'Photo is blurry'));
  });

  it('keeps breakdown actions available in the list as a repair progresses', async () => {
    const user = userEvent.setup();
    vi.spyOn(staffApi, 'getFleetDashboard').mockResolvedValue(null);
    const item = { id: 'b1', vehicleCode: 'CAR-1', breakdownNo: 'BD-1', problem: 'Flat tyre', version: 2 };
    let status = 'REPORTED';
    vi.spyOn(staffApi, 'listBreakdowns').mockImplementation(async () => ({
      page: 0, size: 20, totalItems: 1, totalPages: 1, items: [{ ...item, status }],
    }));
    const acknowledge = vi.spyOn(staffApi, 'acknowledgeBreakdown').mockImplementation(async () => {
      status = 'ACKNOWLEDGED';
    });
    const repair = vi.spyOn(staffApi, 'markBreakdownInRepair').mockImplementation(async () => {
      status = 'IN_REPAIR';
    });
    const resolve = vi.spyOn(staffApi, 'resolveBreakdown').mockImplementation(async () => {
      status = 'RESOLVED';
      return { hasRemainingBlock: false };
    });
    renderWithProviders(<VehiclesPage />, '/staff/vehicles?tab=breakdowns');
    const table = within(await screen.findByRole('table'));
    await user.click(table.getByRole('button', { name: 'Acknowledge' }));
    await user.click(await table.findByRole('button', { name: 'In Repair' }));
    expect(acknowledge).toHaveBeenCalledWith('b1');
    expect(repair).toHaveBeenCalledWith('b1');
    expect(await table.findByText('In Repair')).toBeInTheDocument();
    await user.click(table.getByRole('button', { name: 'Resolve' }));
    await user.click(await screen.findByRole('button', { name: 'Resolve Breakdown' }));
    await user.click(await table.findByRole('button', { name: 'Edit cost' }));
    expect(resolve).toHaveBeenCalledWith('b1', expect.objectContaining({ version: 2 }));
    expect(await screen.findByRole('dialog', { name: 'Correct Breakdown Repair Cost' })).toBeInTheDocument();
    expect(table.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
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

  it('puts Record Result rows first, preserves slot order and opens the chosen test', async () => {
    const user = userEvent.setup();
    const tests = [
      { id: '1', learnerName: 'Asha', status: 'PASSED', slotAt: '2026-12-24T08:00:00Z' },
      { id: '2', learnerName: 'Tejas', status: 'BOOKED', slotAt: '2026-12-26T08:00:00Z' },
      { id: '3', learnerName: 'Meera', status: 'BOOKED', slotAt: '2026-12-30T08:00:00Z' },
    ];
    vi.spyOn(staffApi, 'listRtoTests').mockResolvedValue({
      items: tests.map(test => ({ ...test, testType: 'DRIVING', attemptNo: 1 })),
      page: 0, size: 20, totalItems: 3, totalPages: 1,
    });
    renderWithProviders(<LicencePage />, '/staff/licence?tab=tests');
    const [, first, second, last] = within(await screen.findByRole('table')).getAllByRole('row');
    expect(first).toHaveTextContent('Tejas');
    expect(second).toHaveTextContent('Meera');
    expect(last).toHaveTextContent('Asha');
    expect(last).not.toHaveTextContent('Record Result');
    within(first).getByRole('button', { name: 'Record Result' }).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog')).toHaveTextContent('Tejas · Driving #1');
  });

  it('searches all readiness pages after one debounce and keeps the status filter', async () => {
    const user = userEvent.setup();
    const api = vi.spyOn(staffApi, 'listMockReadiness').mockResolvedValue({
      items: [{ learnerId: 'l1', learnerName: 'Meera Patil', vehicleType: 'CAR', testsTaken: 0, mockReady: false }],
      page: 0, size: 20, totalItems: 1, totalPages: 1,
    });
    renderWithProviders(<TrainingPage />, '/staff/training?page=2&ready=unstarted');
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Not started')).toBeInTheDocument();
    expect(table.getByRole('link', { name: 'Meera Patil' })).toHaveAttribute('href', '/staff/learners/l1?tab=progress');
    await user.type(screen.getByRole('searchbox', { name: /name or phone/ }), 'Meera P');
    expect(api).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
    expect(api.mock.calls[1][0]).toMatchObject({ q: 'Meera P', attempted: false, page: 0 });
    await user.selectOptions(screen.getByLabelText('Readiness status'), 'false');
    expect(api.mock.lastCall[0]).toMatchObject({ q: 'Meera P', attempted: true, ready: false });
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(api.mock.lastCall[0].q).toBeUndefined();
  });

  it('cancels pending training searches on tab changes and clears empty results', async () => {
    const user = userEvent.setup();
    const empty = { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 };
    const readiness = vi.spyOn(staffApi, 'listMockReadiness').mockResolvedValue(empty);
    const feedback = vi.spyOn(staffApi, 'listLessonFeedback').mockResolvedValue(empty);
    renderWithProviders(<TrainingPage />, '/staff/training');
    await user.type(screen.getByRole('searchbox'), 'Patil');
    await user.click(screen.getByRole('tab', { name: 'Lesson Feedback' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    await user.type(screen.getByRole('searchbox'), 'late');
    await user.click(await screen.findByRole('button', { name: 'Clear filters' }));
    expect(readiness).toHaveBeenCalledTimes(1);
    expect(feedback.mock.calls[1][0].q).toBe('late');
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('debounces RTO search, keeps status and resets pagination', async () => {
    const user = userEvent.setup();
    const api = vi.spyOn(staffApi, 'listRtoTests').mockResolvedValue({
      items: [], page: 0, size: 20, totalItems: 0, totalPages: 0,
    });
    renderWithProviders(<LicencePage />, '/staff/licence?tab=tests&page=2&testStatus=PASSED&q=oldCase');
    await user.type(screen.getByRole('searchbox', { name: 'Search RTO tests' }), 'Patil');
    expect(api).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
    expect(api.mock.calls[1][0]).toMatchObject({ q: 'Patil', status: 'PASSED', page: 0 });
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
