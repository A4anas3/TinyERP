package com.firstgear.finance.controller;

import com.firstgear.finance.dto.request.CancelInvoiceRequest;
import com.firstgear.finance.dto.request.SetInstalmentsRequest;
import com.firstgear.finance.dto.response.InvoiceDetailResponse;
import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.entity.InvoiceStatus;
import com.firstgear.finance.service.InvoiceService;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/invoices")
@RequiredArgsConstructor
public class InvoiceController {

    private final InvoiceService invoiceService;

    @GetMapping
    public PageResponse<InvoiceSummaryResponse> listInvoices(
            @RequestParam(required = false) InvoiceStatus status,
            @RequestParam(required = false) UUID learnerId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20, sort = "issuedOn", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return invoiceService.listInvoices(status, learnerId, from, to, q, pageable);
    }

    @GetMapping("/{id}")
    public InvoiceDetailResponse getInvoice(@PathVariable UUID id) {
        return invoiceService.getInvoice(id);
    }

    @GetMapping(value = "/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> getInvoicePdf(@PathVariable UUID id) {
        byte[] pdf = invoiceService.renderInvoicePdf(id);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDisposition(ContentDisposition.inline().filename("invoice-" + id + ".pdf").build());
        return ResponseEntity.ok().headers(headers).body(pdf);
    }

    @PostMapping("/{id}/cancel")
    public InvoiceDetailResponse cancelInvoice(
            @PathVariable UUID id,
            @Valid @RequestBody CancelInvoiceRequest request
    ) {
        return invoiceService.cancelInvoice(id, request);
    }

    @PostMapping("/{id}/reissue")
    public ResponseEntity<InvoiceDetailResponse> reissueInvoice(@PathVariable UUID id) {
        return ResponseEntity.status(HttpStatus.CREATED).body(invoiceService.reissueInvoice(id));
    }

    @PutMapping("/{id}/instalments")
    public InvoiceDetailResponse setInstalments(
            @PathVariable UUID id,
            @Valid @RequestBody SetInstalmentsRequest request
    ) {
        return invoiceService.setInstalments(id, request);
    }
}
