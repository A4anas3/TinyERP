package com.firstgear.finance.controller;

import com.firstgear.finance.dto.request.RecordPaymentRequest;
import com.firstgear.finance.dto.request.RefundPaymentRequest;
import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.entity.PaymentEntryType;
import com.firstgear.finance.entity.PaymentMode;
import com.firstgear.finance.service.PaymentService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping
    public ResponseEntity<PaymentResponse> recordPayment(@Valid @RequestBody RecordPaymentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(paymentService.recordPayment(request));
    }

    @GetMapping
    public PageResponse<PaymentResponse> listPayments(
            @RequestParam(required = false) UUID invoiceId,
            @RequestParam(required = false) UUID learnerId,
            @RequestParam(required = false) PaymentEntryType entryType,
            @RequestParam(required = false) PaymentMode mode,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 20, sort = "paidAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return paymentService.listPayments(invoiceId, learnerId, entryType, mode, from, to, pageable);
    }

    @GetMapping("/{id}/receipt")
    public ResponseEntity<?> getReceipt(
            @PathVariable UUID id,
            @RequestParam(required = false, defaultValue = "json") String format
    ) {
        if ("pdf".equalsIgnoreCase(format)) {
            byte[] pdf = paymentService.renderReceiptPdf(id);
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_PDF);
            headers.setContentDisposition(ContentDisposition.inline().filename("receipt-" + id + ".pdf").build());
            return ResponseEntity.ok().headers(headers).body(pdf);
        }
        return ResponseEntity.ok(paymentService.getReceipt(id));
    }

    @PostMapping("/{id}/refund")
    public ResponseEntity<PaymentResponse> refundPayment(
            @PathVariable UUID id,
            @Valid @RequestBody RefundPaymentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(paymentService.refundPayment(id, request));
    }
}
