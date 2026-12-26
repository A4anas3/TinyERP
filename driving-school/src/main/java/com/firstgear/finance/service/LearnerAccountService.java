package com.firstgear.finance.service;

import com.firstgear.finance.dto.request.SettleAccountRequest;
import com.firstgear.finance.dto.response.CreditNoteResponse;
import com.firstgear.finance.dto.response.DueResponse;
import com.firstgear.finance.dto.response.InstalmentResponse;
import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.dto.response.MyAccountResponse;
import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.dto.response.SettlementResponse;
import com.firstgear.finance.entity.CreditNote;
import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import com.firstgear.finance.entity.Invoice;
import com.firstgear.finance.entity.InvoiceStatus;
import com.firstgear.finance.entity.LearnerAccount;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.exception.FinanceForbiddenException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.InstalmentMapper;
import com.firstgear.finance.mapper.LearnerAccountMapper;
import com.firstgear.finance.mapper.PaymentMapper;
import com.firstgear.finance.repository.CreditNoteRepository;
import com.firstgear.finance.repository.InstalmentRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.repository.LearnerAccountRepository;
import com.firstgear.finance.repository.PaymentRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.LearnerBalanceChanged;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class LearnerAccountService {

    private static final List<InstalmentStatus> OPEN_INSTALMENTS =
            List.of(InstalmentStatus.PENDING, InstalmentStatus.PART_PAID);
    private static final List<InvoiceStatus> ACTIVE_INVOICE_STATUSES =
            List.of(InvoiceStatus.ISSUED, InvoiceStatus.PART_PAID, InvoiceStatus.PAID);

    private final LearnerAccountRepository learnerAccountRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceLineRepository invoiceLineRepository;
    private final InstalmentRepository instalmentRepository;
    private final PaymentRepository paymentRepository;
    private final CreditNoteRepository creditNoteRepository;
    private final NumberSeriesService numberSeriesService;
    private final SummaryService summaryService;
    private final LearnerAccountMapper learnerAccountMapper;
    private final InstalmentMapper instalmentMapper;
    private final PaymentMapper paymentMapper;
    private final FinanceAccessService accessService;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(propagation = Propagation.MANDATORY)
    public LearnerAccount getOrCreateForUpdate(
            UUID learnerId,
            String learnerName,
            String learnerPhone,
            String learnerEmail,
            String parentEmail,
            Boolean parentCanView,
            String courseName
    ) {
        LearnerAccount account = learnerAccountRepository.findByLearnerIdForUpdate(learnerId).orElse(null);
        if (account == null) {
            account = LearnerAccount.builder()
                    .learnerId(learnerId)
                    .learnerName(learnerName)
                    .learnerPhone(learnerPhone)
                    .learnerEmail(FinanceConstants.normalizeEmailOrNull(learnerEmail))
                    .parentEmail(FinanceConstants.normalizeEmailOrNull(parentEmail))
                    .parentCanView(Boolean.TRUE.equals(parentCanView))
                    .courseName(courseName)
                    .totalBilled(FinanceConstants.ZERO)
                    .totalPaid(FinanceConstants.ZERO)
                    .totalDue(FinanceConstants.ZERO)
                    .overdueAmount(FinanceConstants.ZERO)
                    .needsSettlement(Boolean.FALSE)
                    .build();
            account = learnerAccountRepository.saveAndFlush(account);
        } else {
            if (courseName != null && !courseName.isBlank()) {
                account.setCourseName(courseName);
            }
            if (learnerName != null && !learnerName.isBlank()) {
                account.setLearnerName(learnerName);
            }
            if (learnerPhone != null) {
                account.setLearnerPhone(learnerPhone);
            }
            // M23: copy empty/removed email values as NULL
            account.setLearnerEmail(FinanceConstants.normalizeEmailOrNull(learnerEmail));
            account.setParentEmail(FinanceConstants.normalizeEmailOrNull(parentEmail));
            if (parentCanView != null) {
                account.setParentCanView(parentCanView);
            }
        }
        return account;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public LearnerAccount refreshBalancesAndPublish(UUID learnerId, OffsetDateTime lastPaymentAt) {
        LearnerAccount account = learnerAccountRepository.findByLearnerIdForUpdate(learnerId)
                .orElseThrow(() -> new FinanceNotFoundException("Learner account not found for learner: " + learnerId));

        List<Object[]> sums = invoiceRepository.sumTotalsByLearnerId(learnerId);
        BigDecimal totalBilled = FinanceConstants.ZERO;
        BigDecimal totalPaid = FinanceConstants.ZERO;
        BigDecimal totalDue = FinanceConstants.ZERO;
        if (!sums.isEmpty() && sums.getFirst() != null) {
            Object[] row = sums.getFirst();
            totalBilled = FinanceConstants.money((BigDecimal) row[0]);
            totalPaid = FinanceConstants.money((BigDecimal) row[1]);
            totalDue = FinanceConstants.money((BigDecimal) row[2]);
        }

        LocalDate today = FinanceConstants.todayIst();
        List<Instalment> open = instalmentRepository.findByLearnerIdAndStatusInOrderByDueOnAscInstalmentNoAsc(
                learnerId, OPEN_INSTALMENTS
        );
        BigDecimal overdue = FinanceConstants.ZERO;
        LocalDate nextDue = null;
        for (Instalment inst : open) {
            BigDecimal remaining = inst.getAmount().subtract(inst.getPaidAmount());
            if (remaining.signum() <= 0) {
                continue;
            }
            if (inst.getDueOn() != null) {
                if (inst.getDueOn().isBefore(today)) {
                    overdue = overdue.add(remaining);
                }
                if (nextDue == null || inst.getDueOn().isBefore(nextDue)) {
                    nextDue = inst.getDueOn();
                }
            }
        }

        account.setTotalBilled(totalBilled);
        account.setTotalPaid(totalPaid);
        account.setTotalDue(totalDue);
        account.setOverdueAmount(FinanceConstants.money(overdue));
        account.setNextDueOn(nextDue);
        if (lastPaymentAt != null) {
            account.setLastPaymentAt(lastPaymentAt);
        }
        account = learnerAccountRepository.saveAndFlush(account);

        eventPublisher.publishEvent(new LearnerBalanceChanged(
                account.getLearnerId(),
                account.getTotalBilled(),
                account.getTotalPaid(),
                account.getTotalDue(),
                account.getOverdueAmount(),
                account.getNextDueOn(),
                Instant.now()
        ));

        return account;
    }

    /**
     * M8: Single SQL recalculation of overdue amounts and next due dates across all accounts.
     */
    @Transactional
    public int recalculateOverdueAmounts(LocalDate today) {
        int updated = learnerAccountRepository.recalculateAllOverdueAmounts(today);
        log.info("Recalculated overdue amounts for {} learner account(s) as of {}", updated, today);
        return updated;
    }

    /**
     * M24 & M11: Settles a learner's account after course cancellation (OWNER only).
     * Keeps the paid/used part, issues a credit note for the remaining due amount on each open invoice,
     * cancels open instalments, sets due to 0, and clears needs_settlement.
     */
    @Transactional
    public SettlementResponse settleAccount(UUID learnerId, SettleAccountRequest request) {
        accessService.requireOwner();

        LearnerAccount account = learnerAccountRepository.findByLearnerIdForUpdate(learnerId)
                .orElseThrow(() -> new FinanceNotFoundException("Learner account not found for learner: " + learnerId));

        List<Invoice> activeInvoices = invoiceRepository.findByLearnerIdAndStatusInForUpdate(
                learnerId, ACTIVE_INVOICE_STATUSES
        );

        BigDecimal totalPaid = activeInvoices.stream()
                .map(inv -> FinanceConstants.money(inv.getPaidAmount()))
                .reduce(FinanceConstants.ZERO, BigDecimal::add);

        BigDecimal keepAmount = (request != null && request.keepAmount() != null)
                ? FinanceConstants.money(request.keepAmount())
                : totalPaid;

        if (keepAmount.signum() < 0) {
            throw new FinanceBadRequestException("keepAmount cannot be negative");
        }
        if (keepAmount.compareTo(totalPaid) < 0) {
            BigDecimal excess = totalPaid.subtract(keepAmount);
            throw new FinanceConflictException(
                    "REFUND_REQUIRED",
                    "Learner has paid Rs. " + totalPaid.toPlainString()
                            + ", which exceeds keepAmount Rs. " + keepAmount.toPlainString()
                            + ". Refund Rs. " + excess.toPlainString() + " first before settling."
            );
        }
        if (keepAmount.compareTo(totalPaid) > 0) {
            BigDecimal shortfall = keepAmount.subtract(totalPaid);
            throw new FinanceConflictException(
                    "PAYMENT_SHORTFALL",
                    "Cannot settle with due = 0 when keepAmount Rs. " + keepAmount.toPlainString()
                            + " exceeds totalPaid Rs. " + totalPaid.toPlainString()
                            + ". Collect Rs. " + shortfall.toPlainString() + " or lower keepAmount."
            );
        }

        String reason = (request != null && request.reason() != null && !request.reason().isBlank())
                ? request.reason().trim()
                : "Course cancellation settlement";
        LocalDate today = FinanceConstants.todayIst();
        String actor = accessService.emailLower();

        List<CreditNoteResponse> issuedNotes = new ArrayList<>();
        BigDecimal totalCredited = FinanceConstants.ZERO;

        for (Invoice invoice : activeInvoices) {
            BigDecimal openDue = FinanceConstants.money(invoice.getDueAmount());
            if (openDue.signum() > 0) {
                BigDecimal grandTotal = FinanceConstants.money(invoice.getGrandTotal());
                BigDecimal govPart = FinanceConstants.ZERO;
                BigDecimal schoolPart = openDue;
                BigDecimal taxablePart = FinanceConstants.ZERO;
                BigDecimal cgstPart = FinanceConstants.ZERO;
                BigDecimal sgstPart = FinanceConstants.ZERO;

                if (grandTotal.signum() > 0 && invoice.getGovernmentFeeTotal().signum() > 0) {
                    govPart = invoice.getGovernmentFeeTotal().multiply(openDue)
                            .divide(grandTotal, 2, RoundingMode.HALF_UP)
                            .min(openDue);
                    schoolPart = openDue.subtract(govPart);
                }

                BigDecimal schoolTotal = FinanceConstants.money(invoice.getSchoolFeeTotal());
                if (schoolTotal.signum() > 0 && schoolPart.signum() > 0) {
                    BigDecimal totalGstOnInv = FinanceConstants.money(invoice.getCgstAmount())
                            .add(FinanceConstants.money(invoice.getSgstAmount()));
                    cgstPart = invoice.getCgstAmount().multiply(schoolPart)
                            .divide(schoolTotal, 2, RoundingMode.HALF_UP);
                    sgstPart = invoice.getSgstAmount().multiply(schoolPart)
                            .divide(schoolTotal, 2, RoundingMode.HALF_UP);
                    BigDecimal gstPart = cgstPart.add(sgstPart);
                    if (gstPart.compareTo(totalGstOnInv) > 0) {
                        gstPart = totalGstOnInv;
                        cgstPart = gstPart.divide(FinanceConstants.TWO, 2, RoundingMode.HALF_UP);
                        sgstPart = gstPart.subtract(cgstPart);
                    }
                    taxablePart = schoolPart.subtract(gstPart).max(FinanceConstants.ZERO);
                }

                String creditNoteNo = numberSeriesService.nextCreditNoteNo(today);
                CreditNote note = CreditNote.builder()
                        .creditNoteNo(creditNoteNo)
                        .learnerId(learnerId)
                        .invoiceId(invoice.getId())
                        .invoiceNo(invoice.getInvoiceNo())
                        .issuedOn(today)
                        .amount(openDue)
                        .taxableAmount(taxablePart)
                        .cgstAmount(cgstPart)
                        .sgstAmount(sgstPart)
                        .governmentFeeAmount(govPart)
                        .reason(reason)
                        .build();
                note.setCreatedByEmail(actor);
                note = creditNoteRepository.saveAndFlush(note);

                invoice.setCreditedAmount(FinanceConstants.money(invoice.getCreditedAmount()).add(openDue));
                invoice.setDueAmount(FinanceConstants.ZERO);
                // Keep status PAID (even if paidAmount == 0) so original invoice + credit note reconcile cleanly
                // without double-subtracting in SummaryReconciliationService.
                invoice.setStatus(InvoiceStatus.PAID);
                invoiceLineRepository.updateStatusByInvoiceId(invoice.getId(), InvoiceStatus.PAID);
                invoiceRepository.saveAndFlush(invoice);

                // Reflect credit note in daily_summary on settlement date
                summaryService.recordInvoiceCancelled(
                        today,
                        false,
                        taxablePart,
                        cgstPart.add(sgstPart),
                        govPart
                );

                issuedNotes.add(toCreditNoteResponse(note));
                totalCredited = totalCredited.add(openDue);
            }

            instalmentRepository.cancelAllOpenByInvoiceId(invoice.getId());
        }

        account.setNeedsSettlement(Boolean.FALSE);
        learnerAccountRepository.saveAndFlush(account);

        LearnerAccount refreshed = refreshBalancesAndPublish(learnerId, null);

        return new SettlementResponse(
                learnerId,
                keepAmount,
                totalCredited,
                issuedNotes,
                refreshed.getTotalDue(),
                Boolean.TRUE.equals(refreshed.getNeedsSettlement())
        );
    }

    @Transactional(readOnly = true)
    public List<CreditNoteResponse> getCreditNotes(UUID learnerId) {
        verifyCanViewLearner(learnerId);
        return creditNoteRepository.findByLearnerIdOrderByIssuedOnDescCreatedAtDesc(learnerId)
                .stream()
                .map(this::toCreditNoteResponse)
                .toList();
    }

    @Transactional
    public void updateContactCopies(
            UUID learnerId,
            String learnerName,
            String learnerPhone,
            String learnerEmail,
            String parentEmail,
            Boolean parentCanView
    ) {
        learnerAccountRepository.findByLearnerId(learnerId).ifPresent(account -> {
            if (learnerName != null && !learnerName.isBlank()) {
                account.setLearnerName(learnerName);
            }
            account.setLearnerPhone(learnerPhone);
            // M23: copy empty/removed email values as NULL so old email immediately loses access
            account.setLearnerEmail(FinanceConstants.normalizeEmailOrNull(learnerEmail));
            account.setParentEmail(FinanceConstants.normalizeEmailOrNull(parentEmail));
            if (parentCanView != null) {
                account.setParentCanView(parentCanView);
            }
            learnerAccountRepository.saveAndFlush(account);
        });

        // Update live copies on open instalments ONLY. Never modifies invoices or receipts.
        instalmentRepository.updateContactOnOpenInstalments(
                learnerId,
                (learnerName == null || learnerName.isBlank()) ? null : learnerName,
                learnerPhone,
                OPEN_INSTALMENTS
        );
    }

    @Transactional(readOnly = true)
    public String findLearnerEmail(UUID learnerId) {
        return learnerAccountRepository.findByLearnerId(learnerId)
                .map(LearnerAccount::getLearnerEmail)
                .orElse(null);
    }

    @Transactional
    public void markNeedsSettlement(UUID learnerId) {
        learnerAccountRepository.findByLearnerIdForUpdate(learnerId).ifPresent(account -> {
            account.setNeedsSettlement(Boolean.TRUE);
            learnerAccountRepository.save(account);
        });
    }

    @Transactional(readOnly = true)
    public PageResponse<DueResponse> getDues(String query, Pageable pageable) {
        accessService.requireStaffOrOwner();
        // L38: escape %, _, and \ in search query
        String pattern = FinanceConstants.likePattern(query);
        Page<DueResponse> page = learnerAccountRepository.findDues(pattern, pageable);
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public MyAccountResponse getMyAccount() {
        accessService.requireLearner();
        LearnerAccount account = learnerAccountRepository.findByLearnerEmailIgnoreCase(accessService.emailLower())
                .orElseThrow(() -> new FinanceForbiddenException("No learner account matches the authenticated email"));
        return buildAccountResponse(account);
    }

    @Transactional(readOnly = true)
    public MyAccountResponse getChildAccount(UUID learnerId) {
        accessService.requireParent();
        LearnerAccount account = learnerAccountRepository
                .findByLearnerIdAndParentEmailIgnoreCase(learnerId, accessService.emailLower())
                .orElseThrow(() -> new FinanceForbiddenException("No matching child account for this parent"));
        if (!Boolean.TRUE.equals(account.getParentCanView())) {
            throw new FinanceForbiddenException("Parent viewing is not enabled for this learner");
        }
        return buildAccountResponse(account);
    }

    @Transactional(readOnly = true)
    public UUID resolveAuthorizedLearnerIdOrNull() {
        if (accessService.isStaffOrOwner()) {
            return null;
        }
        if (accessService.isLearner()) {
            LearnerAccount account = learnerAccountRepository.findByLearnerEmailIgnoreCase(accessService.emailLower())
                    .orElseThrow(() -> new FinanceForbiddenException("No learner account matches the authenticated email"));
            return account.getLearnerId();
        }
        throw new FinanceForbiddenException("You are not authorized to list this resource");
    }

    @Transactional(readOnly = true)
    public void verifyCanViewLearner(UUID learnerId) {
        if (accessService.isStaffOrOwner()) {
            return;
        }
        String email = accessService.emailLower();
        if (accessService.isLearner()) {
            LearnerAccount account = learnerAccountRepository.findByLearnerId(learnerId)
                    .orElseThrow(() -> new FinanceForbiddenException("Access denied"));
            if (account.getLearnerEmail() == null || !account.getLearnerEmail().equalsIgnoreCase(email)) {
                throw new FinanceForbiddenException("Learners may only view their own financial records");
            }
            return;
        }
        if (accessService.isParent()) {
            LearnerAccount account = learnerAccountRepository.findByLearnerId(learnerId)
                    .orElseThrow(() -> new FinanceForbiddenException("Access denied"));
            if (account.getParentEmail() == null
                    || !account.getParentEmail().equalsIgnoreCase(email)
                    || !Boolean.TRUE.equals(account.getParentCanView())) {
                throw new FinanceForbiddenException("Parent is not permitted to view this learner's financial records");
            }
            return;
        }
        throw new FinanceForbiddenException("Access denied");
    }

    private MyAccountResponse buildAccountResponse(LearnerAccount account) {
        UUID learnerId = account.getLearnerId();
        List<InvoiceSummaryResponse> invoices = invoiceRepository.findSummariesByLearnerId(learnerId);
        List<InstalmentResponse> openInstalments = instalmentRepository
                .findByLearnerIdAndStatusInOrderByDueOnAscInstalmentNoAsc(learnerId, OPEN_INSTALMENTS)
                .stream()
                .map(instalmentMapper::toResponse)
                .toList();
        List<PaymentResponse> recentPayments = paymentRepository
                .findTop20ByLearnerIdOrderByPaidAtDesc(learnerId)
                .stream()
                .map(paymentMapper::toResponse)
                .toList();

        return learnerAccountMapper.toMyAccountResponse(account, invoices, openInstalments, recentPayments);
    }

    private CreditNoteResponse toCreditNoteResponse(CreditNote note) {
        return new CreditNoteResponse(
                note.getId(),
                note.getCreditNoteNo(),
                note.getLearnerId(),
                note.getInvoiceId(),
                note.getInvoiceNo(),
                note.getIssuedOn(),
                note.getAmount(),
                note.getTaxableAmount(),
                note.getCgstAmount(),
                note.getSgstAmount(),
                note.getGovernmentFeeAmount(),
                note.getReason(),
                note.getCreatedAt()
        );
    }
}
