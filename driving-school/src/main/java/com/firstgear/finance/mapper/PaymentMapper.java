package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.dto.response.ReceiptResponse;
import com.firstgear.finance.entity.Invoice;
import com.firstgear.finance.entity.Payment;
import org.springframework.stereotype.Component;

@Component
public class PaymentMapper {

    public PaymentResponse toResponse(Payment payment) {
        return new PaymentResponse(
                payment.getId(),
                payment.getReceiptNo(),
                payment.getInvoiceId(),
                payment.getInvoiceNo(),
                payment.getLearnerId(),
                payment.getLearnerName(),
                payment.getCourseCode(),
                payment.getEntryType(),
                payment.getAmount(),
                payment.getMode(),
                payment.getReferenceNo(),
                payment.getPaidAt(),
                payment.getReceivedByEmail(),
                payment.getReversesPaymentId(),
                payment.getNote(),
                payment.getVersion()
        );
    }

    public ReceiptResponse toReceipt(Payment payment, Invoice invoice) {
        return new ReceiptResponse(
                payment.getId(),
                payment.getReceiptNo(),
                invoice.getSchoolName(),
                invoice.getSchoolAddress(),
                invoice.getSchoolGstin(),
                invoice.getId(),
                invoice.getInvoiceNo(),
                payment.getLearnerId(),
                payment.getLearnerName(),
                payment.getCourseCode(),
                payment.getEntryType(),
                payment.getAmount(),
                payment.getMode(),
                payment.getReferenceNo(),
                payment.getPaidAt(),
                invoice.getGrandTotal(),
                invoice.getPaidAmount(),
                invoice.getDueAmount(),
                payment.getNote(),
                payment.getReceivedByEmail()
        );
    }
}
