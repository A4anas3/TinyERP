package com.firstgear.finance.service;

import com.firstgear.finance.dto.request.AdjustPayrollRequest;
import com.firstgear.finance.dto.request.GeneratePayrollRequest;
import com.firstgear.finance.dto.request.PayPayrollRequest;
import com.firstgear.finance.dto.response.MyEarningsResponse;
import com.firstgear.finance.dto.response.PayrollResponse;
import com.firstgear.finance.dto.response.TeachingEntryResponse;
import com.firstgear.finance.entity.Payroll;
import com.firstgear.finance.entity.PayrollStatus;
import com.firstgear.finance.entity.TeachingEntry;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.exception.FinanceForbiddenException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.PayrollMapper;
import com.firstgear.finance.mapper.TeachingEntryMapper;
import com.firstgear.finance.repository.PayrollRepository;
import com.firstgear.finance.repository.TeachingEntryRepository;
import com.firstgear.shared.dto.response.PageResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PayrollService {

    private final TeachingEntryRepository teachingEntryRepository;
    private final PayrollRepository payrollRepository;
    private final PayrollMapper payrollMapper;
    private final TeachingEntryMapper teachingEntryMapper;
    private final ExpenseService expenseService;
    private final FinanceAccessService accessService;

    /**
     * Records a teaching entry for a completed lesson (idempotent by lessonId).
     * Pay = minutes / 60 * hourlyRate snapshot at the time of the lesson.
     */
    @Transactional
    public void recordTeachingEntry(
            UUID lessonId,
            String lessonNo,
            UUID instructorId,
            String instructorName,
            String instructorEmail,
            LocalDate taughtOn,
            int minutes,
            BigDecimal hourlyRate
    ) {
        if (teachingEntryRepository.existsByLessonId(lessonId)) {
            log.info("Skipping duplicate teaching entry for lessonId={}", lessonId);
            return;
        }
        BigDecimal rate = FinanceConstants.money(hourlyRate);
        BigDecimal amount = rate.multiply(BigDecimal.valueOf(minutes))
                .divide(FinanceConstants.SIXTY, 2, RoundingMode.HALF_UP);

        TeachingEntry entry = TeachingEntry.builder()
                .lessonId(lessonId)
                .lessonNo(lessonNo)
                .instructorId(instructorId)
                .instructorName(instructorName)
                .instructorEmail(instructorEmail == null ? null : instructorEmail.trim().toLowerCase())
                .taughtOn(taughtOn)
                .minutes(minutes)
                .hourlyRate(rate)
                .amount(amount)
                .build();
        entry.setCreatedByEmail("system");
        teachingEntryRepository.saveAndFlush(entry);
    }

    @Transactional(readOnly = true)
    public PageResponse<PayrollResponse> history(UUID instructorId, PayrollStatus status, String q, Pageable pageable) {
        accessService.requireOwner();
        PageRequest page = PageRequest.of(pageable.getPageNumber(), Math.min(100, pageable.getPageSize()));
        return PageResponse.from(payrollRepository.history(instructorId, status, q == null ? "" : q.strip(), page)
                .map(payrollMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public List<PayrollResponse> listPayroll(LocalDate monthParam) {
        accessService.requireOwner();
        LocalDate month = FinanceConstants.firstDayOfMonth(
                monthParam != null ? monthParam : FinanceConstants.todayIst()
        );
        return payrollRepository.findByMonthOrderByInstructorNameAsc(month)
                .stream()
                .map(payrollMapper::toResponse)
                .toList();
    }

    @Transactional
    public List<PayrollResponse> generatePayroll(GeneratePayrollRequest request) {
        accessService.requireOwner();
        LocalDate monthStart = FinanceConstants.firstDayOfMonth(request.month());
        LocalDate monthEnd = monthStart.plusMonths(1).minusDays(1);

        // M6: include every unpaid entry up to end of the month, not only entries dated in this month
        List<TeachingEntry> entries = teachingEntryRepository.findUnpaidUpTo(monthEnd);

        Map<UUID, List<TeachingEntry>> byInstructor = new LinkedHashMap<>();
        for (TeachingEntry entry : entries) {
            byInstructor.computeIfAbsent(entry.getInstructorId(), k -> new ArrayList<>()).add(entry);
        }

        List<PayrollResponse> result = new ArrayList<>();
        for (Map.Entry<UUID, List<TeachingEntry>> group : byInstructor.entrySet()) {
            UUID instructorId = group.getKey();
            List<TeachingEntry> instructorEntries = group.getValue();
            int lessonsCount = instructorEntries.size();
            int totalMinutes = instructorEntries.stream().mapToInt(TeachingEntry::getMinutes).sum();
            BigDecimal gross = instructorEntries.stream()
                    .map(TeachingEntry::getAmount)
                    .reduce(FinanceConstants.ZERO, BigDecimal::add);
            String instructorName = instructorEntries.getLast().getInstructorName();

            var existingOpt = payrollRepository.findByInstructorIdAndMonth(instructorId, monthStart);
            if (existingOpt.isPresent()) {
                Payroll existing = existingOpt.get();
                if (existing.getStatus() == PayrollStatus.DRAFT) {
                    existing.setInstructorName(instructorName);
                    existing.setLessonsCount(lessonsCount);
                    existing.setTotalMinutes(totalMinutes);
                    existing.setGrossAmount(gross);
                    existing.setNetAmount(computeNet(gross, existing.getAdditionAmount(), existing.getDeductionAmount()));
                    existing = payrollRepository.saveAndFlush(existing);
                }
                result.add(payrollMapper.toResponse(existing));
            } else {
                Payroll created = Payroll.builder()
                        .instructorId(instructorId)
                        .instructorName(instructorName)
                        .month(monthStart)
                        .lessonsCount(lessonsCount)
                        .totalMinutes(totalMinutes)
                        .grossAmount(gross)
                        .additionAmount(FinanceConstants.ZERO)
                        .deductionAmount(FinanceConstants.ZERO)
                        .netAmount(gross)
                        .status(PayrollStatus.DRAFT)
                        .build();
                created.setCreatedByEmail(accessService.emailLower());
                created = payrollRepository.saveAndFlush(created);
                result.add(payrollMapper.toResponse(created));
            }
        }
        return result;
    }

    @Transactional
    public PayrollResponse adjustPayroll(UUID id, AdjustPayrollRequest request) {
        accessService.requireOwner();
        Payroll payroll = payrollRepository.findById(id)
                .orElseThrow(() -> new FinanceNotFoundException("Payroll not found: " + id));

        if (!Objects.equals(payroll.getVersion(), request.version())) {
            throw new FinanceConflictException("OPTIMISTIC_LOCK", "Payroll was modified by another user. Please refresh.");
        }
        if (payroll.getStatus() != PayrollStatus.DRAFT) {
            throw new FinanceConflictException("NOT_DRAFT", "Only DRAFT payroll can be adjusted. Late corrections go in next month.");
        }

        BigDecimal addition = FinanceConstants.money(request.additionAmount());
        BigDecimal deduction = FinanceConstants.money(request.deductionAmount());
        if ((addition.signum() > 0 || deduction.signum() > 0)
                && (request.note() == null || request.note().isBlank())) {
            throw new FinanceBadRequestException("adjustment note is required when adding an addition or deduction");
        }

        payroll.setAdditionAmount(addition);
        payroll.setDeductionAmount(deduction);
        payroll.setAdjustmentNote(request.note() == null ? null : request.note().trim());
        payroll.setNetAmount(computeNet(payroll.getGrossAmount(), addition, deduction));

        payroll = payrollRepository.saveAndFlush(payroll);
        return payrollMapper.toResponse(payroll);
    }

    @Transactional
    public PayrollResponse approvePayroll(UUID id) {
        accessService.requireOwner();
        Payroll payroll = payrollRepository.findById(id)
                .orElseThrow(() -> new FinanceNotFoundException("Payroll not found: " + id));
        return payrollMapper.toResponse(approveDraft(payroll));
    }

    private Payroll approveDraft(Payroll payroll) {
        if (payroll.getStatus() != PayrollStatus.DRAFT) {
            throw new FinanceConflictException("INVALID_STATUS", "Only DRAFT payroll can be approved.");
        }

        payroll.setStatus(PayrollStatus.APPROVED);
        payroll = payrollRepository.saveAndFlush(payroll);

        // M7: lock unpaid entries up to end of this payroll month to this payroll on approval
        LocalDate monthEnd = payroll.getMonth().plusMonths(1).minusDays(1);
        teachingEntryRepository.assignPayrollIdUpTo(payroll.getInstructorId(), monthEnd, payroll.getId());
        return payroll;
    }

    @Transactional
    public PayrollResponse approveAndPay(UUID id, PayPayrollRequest request) {
        Payroll draft = loadForPayment(id, request.version());
        return recordPayment(approveDraft(draft), request);
    }

    @Transactional
    public PayrollResponse payPayroll(UUID id, PayPayrollRequest request) {
        return recordPayment(loadForPayment(id, request.version()), request);
    }

    private Payroll loadForPayment(UUID id, Long version) {
        accessService.requireOwner();
        Payroll payroll = payrollRepository.findById(id)
                .orElseThrow(() -> new FinanceNotFoundException("Payroll not found: " + id));

        if (!Objects.equals(payroll.getVersion(), version)) {
            throw new FinanceConflictException("OPTIMISTIC_LOCK", "Payroll was modified by another user. Please refresh.");
        }
        return payroll;
    }

    private PayrollResponse recordPayment(Payroll payroll, PayPayrollRequest request) {
        if (payroll.getStatus() != PayrollStatus.APPROVED) {
            throw new FinanceConflictException("NOT_APPROVED", "Payroll must be APPROVED before it can be paid.");
        }

        payroll.setStatus(PayrollStatus.PAID);
        payroll.setPaidOn(request.paidOn());
        payroll.setPaymentMode(request.paymentMode());
        payroll.setPaymentRef(request.paymentRef() == null ? null : request.paymentRef().trim());
        payroll = payrollRepository.saveAndFlush(payroll);

        // M7: entries were already linked on approve; do NOT touch entries added after approval.

        // Create SALARY expense automatically
        expenseService.createSalaryExpense(
                payroll.getId(),
                payroll.getInstructorName(),
                payroll.getMonth(),
                request.paidOn(),
                payroll.getNetAmount(),
                request.paymentMode()
        );

        return payrollMapper.toResponse(payroll);
    }

    /**
     * Instructor self-service view: own hours and pay only.
     */
    @Transactional(readOnly = true)
    public MyEarningsResponse getMyEarnings(LocalDate monthParam) {
        accessService.requireInstructor();
        String email = accessService.emailLower();
        LocalDate monthStart = FinanceConstants.firstDayOfMonth(
                monthParam != null ? monthParam : FinanceConstants.todayIst()
        );
        LocalDate monthEnd = monthStart.plusMonths(1).minusDays(1);

        List<TeachingEntry> entries = teachingEntryRepository.findByInstructorEmailAndTaughtOnBetween(
                email, monthStart, monthEnd
        );

        UUID instructorId;
        String instructorName;
        if (!entries.isEmpty()) {
            instructorId = entries.getLast().getInstructorId();
            instructorName = entries.getLast().getInstructorName();
        } else {
            List<TeachingEntry> anyEntries = teachingEntryRepository.findAnyByInstructorEmail(email);
            if (anyEntries.isEmpty()) {
                throw new FinanceForbiddenException("No instructor earnings records found for authenticated email");
            }
            instructorId = anyEntries.getFirst().getInstructorId();
            instructorName = anyEntries.getFirst().getInstructorName();
        }

        int totalMinutes = entries.stream().mapToInt(TeachingEntry::getMinutes).sum();
        BigDecimal totalHours = BigDecimal.valueOf(totalMinutes)
                .divide(FinanceConstants.SIXTY, 2, RoundingMode.HALF_UP);
        BigDecimal gross = entries.stream()
                .map(TeachingEntry::getAmount)
                .reduce(FinanceConstants.ZERO, BigDecimal::add);

        var payrollOpt = payrollRepository.findByInstructorIdAndMonth(instructorId, monthStart);
        BigDecimal addition = payrollOpt.map(Payroll::getAdditionAmount).orElse(FinanceConstants.ZERO);
        BigDecimal deduction = payrollOpt.map(Payroll::getDeductionAmount).orElse(FinanceConstants.ZERO);
        BigDecimal net = payrollOpt.map(Payroll::getNetAmount).orElse(gross);
        PayrollStatus status = payrollOpt.map(Payroll::getStatus).orElse(null);
        LocalDate paidOn = payrollOpt.map(Payroll::getPaidOn).orElse(null);

        List<TeachingEntryResponse> entryDtos = entries.stream()
                .map(teachingEntryMapper::toResponse)
                .toList();

        return new MyEarningsResponse(
                instructorId,
                instructorName,
                monthStart,
                entries.size(),
                totalMinutes,
                totalHours,
                gross,
                addition,
                deduction,
                net,
                status,
                paidOn,
                entryDtos
        );
    }

    private BigDecimal computeNet(BigDecimal gross, BigDecimal addition, BigDecimal deduction) {
        BigDecimal net = FinanceConstants.money(gross)
                .add(FinanceConstants.money(addition))
                .subtract(FinanceConstants.money(deduction));
        return net.signum() < 0 ? FinanceConstants.ZERO : net;
    }
}
