package com.firstgear.finance.repository;

import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface InstalmentRepository extends JpaRepository<Instalment, UUID> {

    List<Instalment> findByInvoiceIdOrderByInstalmentNoAsc(UUID invoiceId);

    List<Instalment> findByLearnerIdAndStatusInOrderByDueOnAscInstalmentNoAsc(
            UUID learnerId,
            List<InstalmentStatus> statuses
    );

    /**
     * Single joined paged query for due reminders, excluding settled/needs-settlement accounts (M24, M29).
     */
    @Query(value = """
            SELECT i.id AS id,
                   i.invoice_no AS invoice_no,
                   i.learner_id AS learner_id,
                   i.learner_name AS learner_name,
                   i.learner_phone AS learner_phone,
                   la.learner_email AS learner_email,
                   i.label AS label,
                   i.due_on AS due_on,
                   (i.amount - i.paid_amount) AS remaining_amount
            FROM finance.instalment i
            JOIN finance.learner_account la ON la.learner_id = i.learner_id
            WHERE i.status IN ('PENDING', 'PART_PAID')
              AND i.due_on IS NOT NULL
              AND (i.amount - i.paid_amount) > 0
              AND la.needs_settlement = false
              AND i.due_on <= :maxDueOn
            ORDER BY i.due_on ASC, i.id ASC
            """,
            countQuery = """
            SELECT COUNT(*)
            FROM finance.instalment i
            JOIN finance.learner_account la ON la.learner_id = i.learner_id
            WHERE i.status IN ('PENDING', 'PART_PAID')
              AND i.due_on IS NOT NULL
              AND (i.amount - i.paid_amount) > 0
              AND la.needs_settlement = false
              AND i.due_on <= :maxDueOn
            """,
            nativeQuery = true)
    Page<DueReminderRow> findDueForReminder(@Param("maxDueOn") LocalDate maxDueOn, Pageable pageable);

    void deleteByInvoiceId(UUID invoiceId);

    @Modifying
    @Query("""
            UPDATE Instalment i
            SET i.learnerName = COALESCE(:learnerName, i.learnerName),
                i.learnerPhone = :learnerPhone,
                i.updatedAt = CURRENT_TIMESTAMP
            WHERE i.learnerId = :learnerId
              AND i.status IN :openStatuses
            """)
    int updateContactOnOpenInstalments(
            @Param("learnerId") UUID learnerId,
            @Param("learnerName") String learnerName,
            @Param("learnerPhone") String learnerPhone,
            @Param("openStatuses") List<InstalmentStatus> openStatuses
    );

    @Modifying
    @Query("""
            UPDATE Instalment i
            SET i.status = com.firstgear.finance.entity.InstalmentStatus.CANCELLED,
                i.updatedAt = CURRENT_TIMESTAMP
            WHERE i.invoiceId = :invoiceId
              AND i.status IN (
                  com.firstgear.finance.entity.InstalmentStatus.PENDING,
                  com.firstgear.finance.entity.InstalmentStatus.PART_PAID
              )
            """)
    int cancelAllOpenByInvoiceId(@Param("invoiceId") UUID invoiceId);

    interface DueReminderRow {
        UUID getId();
        String getInvoice_no();
        UUID getLearner_id();
        String getLearner_name();
        String getLearner_phone();
        String getLearner_email();
        String getLabel();
        LocalDate getDue_on();
        BigDecimal getRemaining_amount();
    }
}
