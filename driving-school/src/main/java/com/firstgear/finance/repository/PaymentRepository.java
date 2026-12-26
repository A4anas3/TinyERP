package com.firstgear.finance.repository;

import com.firstgear.finance.dto.response.PaymentResponse;
import com.firstgear.finance.entity.Payment;
import com.firstgear.finance.entity.PaymentEntryType;
import com.firstgear.finance.entity.PaymentMode;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {

    Optional<Payment> findByRequestKey(String requestKey);

    List<Payment> findByInvoiceIdOrderByPaidAtDesc(UUID invoiceId);

    List<Payment> findTop20ByLearnerIdOrderByPaidAtDesc(UUID learnerId);

    @Query("""
            SELECT COALESCE(SUM(p.amount), 0)
            FROM Payment p
            WHERE p.reversesPaymentId = :paymentId
              AND p.entryType = com.firstgear.finance.entity.PaymentEntryType.REFUND
            """)
    BigDecimal sumRefundedAgainst(@Param("paymentId") UUID paymentId);

    @Query("""
            SELECT new com.firstgear.finance.dto.response.PaymentResponse(
                p.id, p.receiptNo, p.invoiceId, p.invoiceNo, p.learnerId, p.learnerName,
                p.courseCode, p.entryType, p.amount, p.mode, p.referenceNo, p.paidAt,
                p.receivedByEmail, p.reversesPaymentId, p.note, p.version
            )
            FROM Payment p
            WHERE (:invoiceId IS NULL OR p.invoiceId = :invoiceId)
              AND (:learnerId IS NULL OR p.learnerId = :learnerId)
              AND (:entryType IS NULL OR p.entryType = :entryType)
              AND (:mode IS NULL OR p.mode = :mode)
              AND p.paidAt >= COALESCE(:fromAt, p.paidAt)
              AND p.paidAt <= COALESCE(:toAt, p.paidAt)
            """)
    Page<PaymentResponse> searchPayments(
            @Param("invoiceId") UUID invoiceId,
            @Param("learnerId") UUID learnerId,
            @Param("entryType") PaymentEntryType entryType,
            @Param("mode") PaymentMode mode,
            @Param("fromAt") OffsetDateTime fromAt,
            @Param("toAt") OffsetDateTime toAt,
            Pageable pageable
    );

    @Query(value = """
            SELECT (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date AS summary_on,
                   COALESCE(SUM(CASE WHEN p.entry_type = 'RECEIPT' AND p.mode = 'CASH' THEN p.amount ELSE 0 END), 0) AS received_cash,
                   COALESCE(SUM(CASE WHEN p.entry_type = 'RECEIPT' AND p.mode = 'CARD' THEN p.amount ELSE 0 END), 0) AS received_card,
                   COALESCE(SUM(CASE WHEN p.entry_type = 'RECEIPT' AND p.mode = 'UPI' THEN p.amount ELSE 0 END), 0) AS received_upi,
                   COALESCE(SUM(CASE WHEN p.entry_type = 'REFUND' THEN p.amount ELSE 0 END), 0) AS refunds
            FROM finance.payment p
            WHERE (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN :fromDate AND :toDate
            GROUP BY (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date
            """, nativeQuery = true)
    List<DailyPaymentAggregate> aggregateDailyPayments(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    interface DailyPaymentAggregate {
        LocalDate getSummary_on();
        BigDecimal getReceived_cash();
        BigDecimal getReceived_card();
        BigDecimal getReceived_upi();
        BigDecimal getRefunds();
    }
}
