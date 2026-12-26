package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.InstalmentResponse;
import com.firstgear.finance.entity.Instalment;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class InstalmentMapper {

    public InstalmentResponse toResponse(Instalment instalment) {
        BigDecimal remaining = instalment.getAmount().subtract(instalment.getPaidAmount());
        if (remaining.signum() < 0) {
            remaining = BigDecimal.ZERO;
        }
        return new InstalmentResponse(
                instalment.getId(),
                instalment.getInvoiceId(),
                instalment.getInvoiceNo(),
                instalment.getInstalmentNo(),
                instalment.getLabel(),
                instalment.getDueOn(),
                instalment.getDueBeforeTest(),
                instalment.getAmount(),
                instalment.getPaidAmount(),
                remaining,
                instalment.getStatus()
        );
    }
}
