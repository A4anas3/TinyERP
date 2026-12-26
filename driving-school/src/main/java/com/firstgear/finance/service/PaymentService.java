package com.firstgear.finance.service;

import com.firstgear.finance.dto.request.RecordPaymentRequest;
import com.firstgear.finance.dto.request.RefundPaymentRequest;
import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.dto.response.ReceiptResponse;
import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import com.firstgear.finance.entity.Invoice;
import com.firstgear.finance.entity.InvoiceStatus;
import com.firstgear.finance.entity.Payment;
import com.firstgear.finance.entity.PaymentEntryType;
import com.firstgear.finance.entity.PaymentMode;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.PaymentMapper;
import com.firstgear.finance.repository.InstalmentRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.repository.PaymentRepository;
import com.firstgear.finance.service.export.SimplePdfWriter;
import com.firstgear.shared.dto.response.PageResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceLineRepository invoiceLineRepository;
    private final InstalmentRepository instalmentRepository;
    private final PaymentMapper paymentMapper;
    private final NumberSeriesService numberSeriesService;
    private final LearnerAccountService learnerAccountService;
    private final SummaryService summaryService;
    private final FinanceAccessService accessService;
    private final SimplePdfWriter pdfWriter;

    @Transactional
    public PaymentResponse recordPayment(RecordPaymentRequest request) {
        accessService.requireStaffOrOwner();

        // Idempotency check: same requestKey returns the original payment without double-charging
        var existing = paymentRepository.findByRequestKey(request.requestKey().trim());
        if (existing.isPresent()) {
            log.info("Returning existing payment for duplicate requestKey={}", request.requestKey());
            return paymentMapper.toResponse(existing.get());
        }

        if (request.mode() != PaymentMode.CASH
                && (request.referenceNo() == null || request.referenceNo().isBlank())) {
            throw new FinanceBadRequestException("referenceNo is required for CARD and UPI payments");
        }

        BigDecimal amount = FinanceConstants.money(request.amount());
        if (amount.signum() <= 0) {
            throw new FinanceBadRequestException("Payment amount must be positive");
        }

        // PESSIMISTIC_WRITE prevents two parallel payments from exceeding the due amount
        Invoice invoice = invoiceRepository.findByIdForUpdate(request.invoiceId())
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + request.invoiceId()));

        if (invoice.getStatus() == InvoiceStatus.CANCELLED || invoice.getStatus() == InvoiceStatus.DRAFT) {
            throw new FinanceConflictException("INVALID_INVOICE_STATUS",
                    "Cannot record payment on invoice with status " + invoice.getStatus());
        }
        if (amount.compareTo(invoice.getDueAmount()) > 0) {
            throw new FinanceConflictException("EXCEEDS_DUE",
                    "Payment amount (" + amount.toPlainString()
                            + ") exceeds invoice due amount (" + invoice.getDueAmount().toPlainString() + ").");
        }

        OffsetDateTime paidAt = request.paidAt() != null
                ? request.paidAt()
                : OffsetDateTime.now(ZoneOffset.UTC);
        LocalDate paidDateIst = paidAt.atZoneSameInstant(FinanceConstants.BUSINESS_ZONE).toLocalDate();

        String receiptNo = numberSeriesService.nextReceiptNo(paidDateIst);
        String actorEmail = accessService.emailLower();

        Payment payment = Payment.builder()
                .receiptNo(receiptNo)
                .invoiceId(invoice.getId())
                .invoiceNo(invoice.getInvoiceNo())
                .learnerId(invoice.getLearnerId())
                .learnerName(invoice.getLearnerName())
                .courseCode(invoice.getCourseCode())
                .entryType(PaymentEntryType.RECEIPT)
                .amount(amount)
                .mode(request.mode())
                .referenceNo(request.referenceNo() == null ? null : request.referenceNo().trim())
                .paidAt(paidAt)
                .receivedByEmail(actorEmail)
                .requestKey(request.requestKey().trim())
                .note(request.note())
                .build();
        payment.setCreatedByEmail(actorEmail);
        payment = paymentRepository.saveAndFlush(payment);

        // Apply to oldest instalment first
        applyToInstalmentsOldestFirst(invoice.getId(), amount);

        // Update invoice totals & status
        BigDecimal newPaid = invoice.getPaidAmount().add(amount);
        BigDecimal newDue = invoice.getGrandTotal().subtract(newPaid);
        InvoiceStatus newStatus = newDue.signum() == 0 ? InvoiceStatus.PAID : InvoiceStatus.PART_PAID;
        invoice.setPaidAmount(newPaid);
        invoice.setDueAmount(newDue);
        invoice.setStatus(newStatus);
        invoiceRepository.saveAndFlush(invoice);
        invoiceLineRepository.updateStatusByInvoiceId(invoice.getId(), newStatus);

        // Update daily summary atomically
        summaryService.recordPaymentReceipt(paidDateIst, request.mode(), amount);

        // Update learner account and publish LearnerBalanceChanged
        learnerAccountService.refreshBalancesAndPublish(invoice.getLearnerId(), paidAt);

        return paymentMapper.toResponse(payment);
    }

    /**
     * Refunds are ALWAYS new rows (never deletes or edits a payment). OWNER only.
     */
    @Transactional
    public PaymentResponse refundPayment(UUID paymentId, RefundPaymentRequest request) {
        accessService.requireOwner();

        var existing = paymentRepository.findByRequestKey(request.requestKey().trim());
        if (existing.isPresent()) {
            log.info("Returning existing refund for duplicate requestKey={}", request.requestKey());
            return paymentMapper.toResponse(existing.get());
        }

        Payment original = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new FinanceNotFoundException("Payment not found: " + paymentId));

        if (original.getEntryType() != PaymentEntryType.RECEIPT) {
            throw new FinanceBadRequestException("Only a RECEIPT payment can be refunded");
        }

        Invoice invoice = invoiceRepository.findByIdForUpdate(original.getInvoiceId())
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + original.getInvoiceId()));

        BigDecimal refundAmount = FinanceConstants.money(request.amount());
        BigDecimal alreadyRefunded = FinanceConstants.money(paymentRepository.sumRefundedAgainst(paymentId));
        BigDecimal refundable = original.getAmount().subtract(alreadyRefunded);
        if (refundAmount.compareTo(refundable) > 0) {
            throw new FinanceConflictException("EXCEEDS_REFUNDABLE",
                    "Refund amount (" + refundAmount.toPlainString()
                            + ") exceeds remaining refundable amount (" + refundable.toPlainString() + ").");
        }

        PaymentMode refundMode = request.mode() != null ? request.mode() : original.getMode();
        if (refundMode != PaymentMode.CASH
                && (request.referenceNo() == null || request.referenceNo().isBlank())) {
            throw new FinanceBadRequestException("referenceNo is required for CARD and UPI refunds");
        }

        OffsetDateTime refundAt = OffsetDateTime.now(ZoneOffset.UTC);
        LocalDate refundDateIst = refundAt.atZoneSameInstant(FinanceConstants.BUSINESS_ZONE).toLocalDate();
        String receiptNo = numberSeriesService.nextReceiptNo(refundDateIst);
        String actorEmail = accessService.emailLower();

        Payment refund = Payment.builder()
                .receiptNo(receiptNo)
                .invoiceId(invoice.getId())
                .invoiceNo(invoice.getInvoiceNo())
                .learnerId(invoice.getLearnerId())
                .learnerName(invoice.getLearnerName())
                .courseCode(invoice.getCourseCode())
                .entryType(PaymentEntryType.REFUND)
                .amount(refundAmount)
                .mode(refundMode)
                .referenceNo(request.referenceNo() == null ? null : request.referenceNo().trim())
                .paidAt(refundAt)
                .receivedByEmail(actorEmail)
                .reversesPaymentId(original.getId())
                .requestKey(request.requestKey().trim())
                .note(request.reason().trim())
                .build();
        refund.setCreatedByEmail(actorEmail);
        refund = paymentRepository.saveAndFlush(refund);

        // Reverse instalment allocations newest first
        reverseFromInstalmentsNewestFirst(invoice.getId(), refundAmount);

        BigDecimal newPaid = invoice.getPaidAmount().subtract(refundAmount);
        if (newPaid.signum() < 0) {
            newPaid = FinanceConstants.ZERO;
        }
        BigDecimal newDue = invoice.getGrandTotal().subtract(newPaid);
        InvoiceStatus newStatus = newPaid.signum() == 0
                ? InvoiceStatus.ISSUED
                : (newDue.signum() == 0 ? InvoiceStatus.PAID : InvoiceStatus.PART_PAID);
        invoice.setPaidAmount(newPaid);
        invoice.setDueAmount(newDue);
        invoice.setStatus(newStatus);
        invoiceRepository.saveAndFlush(invoice);
        invoiceLineRepository.updateStatusByInvoiceId(invoice.getId(), newStatus);

        summaryService.recordRefund(refundDateIst, refundAmount);
        learnerAccountService.refreshBalancesAndPublish(invoice.getLearnerId(), null);

        return paymentMapper.toResponse(refund);
    }

    @Transactional(readOnly = true)
    public PageResponse<PaymentResponse> listPayments(
            UUID invoiceId,
            UUID learnerId,
            PaymentEntryType entryType,
            PaymentMode mode,
            LocalDate from,
            LocalDate to,
            Pageable pageable
    ) {
        UUID effectiveLearnerId = learnerId;
        if (accessService.isLearner()) {
            effectiveLearnerId = learnerAccountService.resolveAuthorizedLearnerIdOrNull();
        } else if (accessService.isParent()) {
            if (learnerId == null) {
                throw new FinanceBadRequestException("learnerId is required for PARENT role");
            }
            learnerAccountService.verifyCanViewLearner(learnerId);
            effectiveLearnerId = learnerId;
        } else {
            accessService.requireStaffOrOwner();
        }

        OffsetDateTime fromAt = from == null ? null : from.atStartOfDay(FinanceConstants.BUSINESS_ZONE).toOffsetDateTime();
        OffsetDateTime toAt = to == null ? null : to.atTime(LocalTime.MAX).atZone(FinanceConstants.BUSINESS_ZONE).toOffsetDateTime();

        Page<PaymentResponse> page = paymentRepository.searchPayments(
                invoiceId, effectiveLearnerId, entryType, mode, fromAt, toAt, pageable
        );
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public ReceiptResponse getReceipt(UUID paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new FinanceNotFoundException("Payment not found: " + paymentId));
        learnerAccountService.verifyCanViewLearner(payment.getLearnerId());
        Invoice invoice = invoiceRepository.findById(payment.getInvoiceId())
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + payment.getInvoiceId()));
        return paymentMapper.toReceipt(payment, invoice);
    }

    @Transactional(readOnly = true)
    public byte[] renderReceiptPdf(UUID paymentId) {
        return pdfWriter.generateReceiptPdf(getReceipt(paymentId));
    }

    private void applyToInstalmentsOldestFirst(UUID invoiceId, BigDecimal amount) {
        List<Instalment> instalments = instalmentRepository.findByInvoiceIdOrderByInstalmentNoAsc(invoiceId);
        instalments.sort(Comparator
                .comparing(Instalment::getDueOn, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(Instalment::getInstalmentNo));

        BigDecimal remainingToApply = amount;
        for (Instalment inst : instalments) {
            if (remainingToApply.signum() <= 0) {
                break;
            }
            if (inst.getStatus() == InstalmentStatus.PAID || inst.getStatus() == InstalmentStatus.CANCELLED) {
                continue;
            }
            BigDecimal instRemaining = inst.getAmount().subtract(inst.getPaidAmount());
            if (instRemaining.signum() <= 0) {
                inst.setStatus(InstalmentStatus.PAID);
                continue;
            }
            BigDecimal applied = remainingToApply.min(instRemaining);
            inst.setPaidAmount(inst.getPaidAmount().add(applied));
            inst.setStatus(inst.getPaidAmount().compareTo(inst.getAmount()) >= 0
                    ? InstalmentStatus.PAID
                    : InstalmentStatus.PART_PAID);
            remainingToApply = remainingToApply.subtract(applied);
        }
        instalmentRepository.saveAll(instalments);
    }

    private void reverseFromInstalmentsNewestFirst(UUID invoiceId, BigDecimal amount) {
        List<Instalment> instalments = instalmentRepository.findByInvoiceIdOrderByInstalmentNoAsc(invoiceId);
        instalments.sort(Comparator
                .comparing(Instalment::getInstalmentNo)
                .reversed());

        BigDecimal remainingToReverse = amount;
        for (Instalment inst : instalments) {
            if (remainingToReverse.signum() <= 0) {
                break;
            }
            if (inst.getPaidAmount().signum() <= 0) {
                continue;
            }
            BigDecimal reversed = remainingToReverse.min(inst.getPaidAmount());
            BigDecimal updatedPaid = inst.getPaidAmount().subtract(reversed);
            inst.setPaidAmount(updatedPaid);
            if (inst.getStatus() != InstalmentStatus.CANCELLED) {
                inst.setStatus(updatedPaid.signum() == 0
                        ? InstalmentStatus.PENDING
                        : (updatedPaid.compareTo(inst.getAmount()) >= 0
                                ? InstalmentStatus.PAID
                                : InstalmentStatus.PART_PAID));
            }
            remainingToReverse = remainingToReverse.subtract(reversed);
        }
        instalmentRepository.saveAll(instalments);
    }
}
