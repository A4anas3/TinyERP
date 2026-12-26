package com.firstgear.finance.service;

import com.firstgear.finance.dto.response.DueResponse;
import com.firstgear.finance.dto.response.InstalmentResponse;
import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.dto.response.MyAccountResponse;
import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import com.firstgear.finance.entity.LearnerAccount;
import com.firstgear.finance.exception.FinanceForbiddenException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.InstalmentMapper;
import com.firstgear.finance.mapper.LearnerAccountMapper;
import com.firstgear.finance.mapper.PaymentMapper;
import com.firstgear.finance.repository.InstalmentRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.repository.LearnerAccountRepository;
import com.firstgear.finance.repository.PaymentRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.LearnerBalanceChanged;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LearnerAccountService {

    private static final List<InstalmentStatus> OPEN_INSTALMENTS =
            List.of(InstalmentStatus.PENDING, InstalmentStatus.PART_PAID);

    private final LearnerAccountRepository learnerAccountRepository;
    private final InvoiceRepository invoiceRepository;
    private final InstalmentRepository instalmentRepository;
    private final PaymentRepository paymentRepository;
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
                    .learnerEmail(learnerEmail == null ? null : learnerEmail.trim().toLowerCase())
                    .parentEmail(parentEmail == null ? null : parentEmail.trim().toLowerCase())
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
            if (learnerEmail != null) {
                account.setLearnerEmail(learnerEmail.trim().toLowerCase());
            }
            if (parentEmail != null) {
                account.setParentEmail(parentEmail.trim().toLowerCase());
            }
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
            if (learnerPhone != null) {
                account.setLearnerPhone(learnerPhone);
            }
            if (learnerEmail != null) {
                account.setLearnerEmail(learnerEmail.trim().toLowerCase());
            }
            if (parentEmail != null) {
                account.setParentEmail(parentEmail.trim().toLowerCase());
            }
            if (parentCanView != null) {
                account.setParentCanView(parentCanView);
            }
            learnerAccountRepository.save(account);
        });

        // Update live copies on open instalments ONLY. Never modifies invoices or receipts.
        instalmentRepository.updateContactOnOpenInstalments(
                learnerId,
                learnerName,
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
        String pattern = (query == null || query.isBlank()) ? "%" : "%" + query.trim().toLowerCase() + "%";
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
}
