package com.firstgear.finance.controller;

import com.firstgear.finance.dto.request.AdjustPayrollRequest;
import com.firstgear.finance.dto.request.GeneratePayrollRequest;
import com.firstgear.finance.dto.request.PayPayrollRequest;
import com.firstgear.finance.dto.response.MyEarningsResponse;
import com.firstgear.finance.dto.response.PayrollResponse;
import com.firstgear.finance.service.PayrollService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PayrollController {

    private final PayrollService payrollService;

    @GetMapping("/payroll")
    public List<PayrollResponse> listPayroll(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate month
    ) {
        return payrollService.listPayroll(month);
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

    @PostMapping("/payroll/{id}/pay")
    public PayrollResponse payPayroll(
            @PathVariable UUID id,
            @Valid @RequestBody PayPayrollRequest request
    ) {
        return payrollService.payPayroll(id, request);
    }

    @GetMapping("/me/earnings")
    public MyEarningsResponse getMyEarnings(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate month
    ) {
        return payrollService.getMyEarnings(month);
    }
}
