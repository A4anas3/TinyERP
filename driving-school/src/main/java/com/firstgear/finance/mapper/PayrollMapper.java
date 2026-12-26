package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.PayrollResponse;
import com.firstgear.finance.entity.Payroll;
import org.springframework.stereotype.Component;

@Component
public class PayrollMapper {

    public PayrollResponse toResponse(Payroll payroll) {
        return new PayrollResponse(
                payroll.getId(),
                payroll.getInstructorId(),
                payroll.getInstructorName(),
                payroll.getMonth(),
                payroll.getLessonsCount(),
                payroll.getTotalMinutes(),
                payroll.getGrossAmount(),
                payroll.getAdditionAmount(),
                payroll.getDeductionAmount(),
                payroll.getAdjustmentNote(),
                payroll.getNetAmount(),
                payroll.getStatus(),
                payroll.getPaidOn(),
                payroll.getPaymentMode(),
                payroll.getPaymentRef(),
                payroll.getVersion()
        );
    }
}
