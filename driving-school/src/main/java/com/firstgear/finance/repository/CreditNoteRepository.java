package com.firstgear.finance.repository;

import com.firstgear.finance.entity.CreditNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface CreditNoteRepository extends JpaRepository<CreditNote, UUID> {

    List<CreditNote> findByLearnerIdOrderByIssuedOnDescCreatedAtDesc(UUID learnerId);

    List<CreditNote> findByInvoiceIdOrderByIssuedOnDescCreatedAtDesc(UUID invoiceId);

    @Query(value = """
            SELECT c.issued_on AS summary_on,
                   COALESCE(SUM(c.taxable_amount), 0) AS taxable_amount,
                   COALESCE(SUM(c.cgst_amount + c.sgst_amount), 0) AS gst_amount,
                   COALESCE(SUM(c.government_fee_amount), 0) AS government_fee_amount
            FROM finance.credit_note c
            WHERE c.issued_on BETWEEN :fromDate AND :toDate
            GROUP BY c.issued_on
            """, nativeQuery = true)
    List<DailyCreditNoteAggregate> aggregateDailyCreditNotes(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    interface DailyCreditNoteAggregate {
        LocalDate getSummary_on();
        BigDecimal getTaxable_amount();
        BigDecimal getGst_amount();
        BigDecimal getGovernment_fee_amount();
    }
}
