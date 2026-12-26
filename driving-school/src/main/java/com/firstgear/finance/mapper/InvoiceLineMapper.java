package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.InvoiceLineResponse;
import com.firstgear.finance.entity.InvoiceLine;
import org.springframework.stereotype.Component;

@Component
public class InvoiceLineMapper {

    public InvoiceLineResponse toResponse(InvoiceLine line) {
        return new InvoiceLineResponse(
                line.getId(),
                line.getIncomeType(),
                line.getDescription(),
                line.getTaxCode(),
                line.getQuantity(),
                line.getUnitPrice(),
                line.getTaxableAmount(),
                line.getGstRatePercent(),
                line.getGstAmount(),
                line.getCgstAmount(),
                line.getSgstAmount(),
                line.getLineTotal(),
                line.getLessonId()
        );
    }
}
