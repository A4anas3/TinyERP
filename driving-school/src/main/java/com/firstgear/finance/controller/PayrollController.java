package com.firstgear.finance.controller;

import com.firstgear.finance.dto.request.AdjustPayrollRequest;
import com.firstgear.finance.dto.request.GeneratePayrollRequest;
import com.firstgear.finance.dto.request.PayPayrollRequest;
import com.firstgear.finance.dto.response.MyEarningsResponse;
import com.firstgear.finance.dto.response.PayrollResponse;
import com.firstgear.finance.entity.PayrollStatus;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.service.PayrollService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PayrollController {

    private final PayrollService payrollService;

    @GetMapping("/payroll")
    public List<PayrollResponse> listPayroll(
            @RequestParam(required = false) String month
    ) {
        return payrollService.listPayroll(parseMonth(month));
    }

    @GetMapping("/payroll/history")
    public PageResponse<PayrollResponse> history(
            @RequestParam(required = false) UUID instructorId,
            @RequestParam(required = false) PayrollStatus status,
            @RequestParam(required = false) String q,
            Pageable pageable
    ) {
        return payrollService.history(instructorId, status, q, pageable);
    }

    @PostMapping("/payroll/generate")
    public List<PayrollResponse> generatePayroll(@Valid @RequestBody GeneratePayrollRequest request) {
        return payrollService.generatePayroll(request);
    }

    @PostMapping("/payroll/{id}/adjust")
    public PayrollResponse adjustPayroll(
            @PathVariable UUID id,
            @Valid @RequestBody AdjustPayrollRequest request
    ) {
        return payrollService.adjustPayroll(id, request);
    }

    @PostMapping("/payroll/{id}/approve")
    public PayrollResponse approvePayroll(@PathVariable UUID id) {
        return payrollService.approvePayroll(id);
    }

    @PostMapping("/payroll/{id}/approve-and-pay")
    public PayrollResponse approveAndPay(@PathVariable UUID id, @Valid @RequestBody PayPayrollRequest request) {
        return payrollService.approveAndPay(id, request);
    }

    @PostMapping("/payroll/{id}/pay")
    public PayrollResponse payPayroll(
            @PathVariable UUID id,
            @Valid @RequestBody PayPayrollRequest request
    ) {
        return payrollService.payPayroll(id, request);
    }

    @GetMapping("/me/earnings")
    public MyEarningsResponse getMyEarnings(
            @RequestParam(required = false) String month
    ) {
        return payrollService.getMyEarnings(parseMonth(month));
    }

    /**
     * Accepts both YYYY-MM (e.g. 2026-12) and YYYY-MM-DD (e.g. 2026-12-01) (M18).
     */
    private LocalDate parseMonth(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        try {
            if (trimmed.length() == 7) {
                return YearMonth.parse(trimmed).atDay(1);
            }
            return LocalDate.parse(trimmed).withDayOfMonth(1);
        } catch (DateTimeParseException ex) {
            throw new FinanceBadRequestException("Invalid month format. Use YYYY-MM (e.g. 2026-12).");
        }
    }
}
