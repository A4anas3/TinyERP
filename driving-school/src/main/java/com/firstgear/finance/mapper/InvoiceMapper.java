package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.InstalmentResponse;
import com.firstgear.finance.dto.response.InvoiceDetailResponse;
import com.firstgear.finance.dto.response.InvoiceLineResponse;
import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.entity.IncomeType;
import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.Invoice;
import com.firstgear.finance.entity.InvoiceLine;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
@RequiredArgsConstructor
public class InvoiceMapper {

    private final InvoiceLineMapper invoiceLineMapper;
    private final InstalmentMapper instalmentMapper;

    public InvoiceSummaryResponse toSummary(Invoice invoice) {
        return new InvoiceSummaryResponse(
                invoice.getId(),
                invoice.getInvoiceNo(),
                invoice.getLearnerId(),
                invoice.getLearnerName(),
                invoice.getCourseCode(),
                invoice.getCourseName(),
                invoice.getIssuedOn(),
                invoice.getSchoolFeeTotal(),
                invoice.getGovernmentFeeTotal(),
                invoice.getGrandTotal(),
                invoice.getPaidAmount(),
                invoice.getDueAmount(),
                invoice.getStatus(),
                invoice.getVersion()
        );
    }

    public InvoiceDetailResponse toDetail(
            Invoice invoice,
            List<InvoiceLine> allLines,
            List<Instalment> instalments
    ) {
        List<InvoiceLineResponse> schoolLines = new ArrayList<>();
        List<InvoiceLineResponse> governmentFeeLines = new ArrayList<>();
        for (InvoiceLine line : allLines) {
            InvoiceLineResponse dto = invoiceLineMapper.toResponse(line);
            if (line.getIncomeType() == IncomeType.GOVERNMENT_FEE) {
                governmentFeeLines.add(dto);
            } else {
                schoolLines.add(dto);
            }
        }
        List<InstalmentResponse> instalmentResponses = instalments.stream()
                .map(instalmentMapper::toResponse)
                .toList();

        return new InvoiceDetailResponse(
                invoice.getId(),
                invoice.getInvoiceNo(),
                invoice.getLearnerId(),
                invoice.getLearnerName(),
                invoice.getLearnerPhone(),
                invoice.getLearnerEmail(),
                invoice.getLearnerAddress(),
                invoice.getEnrolmentId(),
                invoice.getCourseCode(),
                invoice.getCourseName(),
                invoice.getSchoolName(),
                invoice.getSchoolAddress(),
                invoice.getSchoolGstin(),
                invoice.getIssuedOn(),
                invoice.getTaxableAmount(),
                invoice.getCgstAmount(),
                invoice.getSgstAmount(),
                invoice.getSchoolFeeTotal(),
                invoice.getGovernmentFeeTotal(),
                invoice.getGrandTotal(),
                invoice.getPaidAmount(),
                invoice.getDueAmount(),
                invoice.getStatus(),
                invoice.getCancelReason(),
                invoice.getSourceRef(),
                invoice.getReplacesInvoiceId(),
                invoice.getCreditedAmount(),
                invoice.getPdfPath(),
                schoolLines,
                governmentFeeLines,
                instalmentResponses,
                invoice.getVersion(),
                invoice.getCreatedAt(),
                invoice.getUpdatedAt()
        );
    }
}
