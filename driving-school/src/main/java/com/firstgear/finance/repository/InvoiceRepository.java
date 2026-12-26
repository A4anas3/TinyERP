package com.firstgear.finance.repository;

import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.entity.Invoice;
import com.firstgear.finance.entity.InvoiceStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Invoice i WHERE i.id = :id")
    Optional<Invoice> findByIdForUpdate(@Param("id") UUID id);

    @Query("SELECT i FROM Invoice i WHERE i.sourceRef = :sourceRef AND i.status <> com.firstgear.finance.entity.InvoiceStatus.CANCELLED")
    Optional<Invoice> findActiveBySourceRef(@Param("sourceRef") String sourceRef);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT i FROM Invoice i
            WHERE i.learnerId = :learnerId
              AND i.status IN :statuses
            ORDER BY i.issuedOn ASC, i.createdAt ASC
            """)
    List<Invoice> findByLearnerIdAndStatusInForUpdate(
            @Param("learnerId") UUID learnerId,
            @Param("statuses") List<InvoiceStatus> statuses
    );

    List<Invoice> findByLearnerIdOrderByIssuedOnDescCreatedAtDesc(UUID learnerId);

    @Query("""
            SELECT new com.firstgear.finance.dto.response.InvoiceSummaryResponse(
                i.id, i.invoiceNo, i.learnerId, i.learnerName, i.courseCode, i.courseName,
                i.issuedOn, i.schoolFeeTotal, i.governmentFeeTotal, i.grandTotal,
                i.paidAmount, i.dueAmount, i.status, i.version
            )
            FROM Invoice i
            WHERE i.learnerId = :learnerId
            ORDER BY i.issuedOn DESC, i.createdAt DESC
            """)
    List<InvoiceSummaryResponse> findSummariesByLearnerId(@Param("learnerId") UUID learnerId);

    @Query("""
            SELECT new com.firstgear.finance.dto.response.InvoiceSummaryResponse(
                i.id, i.invoiceNo, i.learnerId, i.learnerName, i.courseCode, i.courseName,
                i.issuedOn, i.schoolFeeTotal, i.governmentFeeTotal, i.grandTotal,
                i.paidAmount, i.dueAmount, i.status, i.version
            )
            FROM Invoice i
            WHERE (:status IS NULL OR i.status = :status)
              AND (:learnerId IS NULL OR i.learnerId = :learnerId)
              AND i.issuedOn >= COALESCE(:fromDate, i.issuedOn)
              AND i.issuedOn <= COALESCE(:toDate, i.issuedOn)
              AND (LOWER(COALESCE(i.invoiceNo, '')) LIKE :pattern ESCAPE '\\'
                   OR LOWER(i.learnerName) LIKE :pattern ESCAPE '\\')
            """)
    Page<InvoiceSummaryResponse> searchSummaries(
            @Param("status") InvoiceStatus status,
            @Param("learnerId") UUID learnerId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("pattern") String pattern,
            Pageable pageable
    );

    @Query("""
            SELECT i FROM Invoice i
            WHERE i.status IN :statuses
              AND i.issuedOn >= :fromDate
              AND i.issuedOn <= :toDate
            """)
    List<Invoice> findByStatusesAndIssuedOnBetween(
            @Param("statuses") List<InvoiceStatus> statuses,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query(value = """
            SELECT i.issued_on AS summary_on,
                   COALESCE(SUM(i.taxable_amount), 0) AS billed_net,
                   COALESCE(SUM(i.cgst_amount + i.sgst_amount), 0) AS gst_billed,
                   COALESCE(SUM(i.government_fee_total), 0) AS government_fees_billed,
                   COUNT(*) FILTER (WHERE i.source_ref LIKE 'ENROLMENT:%')::int AS enrolments
            FROM finance.invoice i
            WHERE i.status NOT IN ('DRAFT', 'CANCELLED')
              AND i.issued_on BETWEEN :fromDate AND :toDate
            GROUP BY i.issued_on
            """, nativeQuery = true)
    List<DailyInvoiceAggregate> aggregateDailyInvoices(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT COALESCE(SUM(i.grandTotal - i.creditedAmount), 0), COALESCE(SUM(i.paidAmount), 0), COALESCE(SUM(i.dueAmount), 0)
            FROM Invoice i
            WHERE i.learnerId = :learnerId
              AND i.status <> com.firstgear.finance.entity.InvoiceStatus.CANCELLED
              AND i.status <> com.firstgear.finance.entity.InvoiceStatus.DRAFT
            """)
    List<Object[]> sumTotalsByLearnerId(@Param("learnerId") UUID learnerId);

    interface DailyInvoiceAggregate {
        LocalDate getSummary_on();
        java.math.BigDecimal getBilled_net();
        java.math.BigDecimal getGst_billed();
        java.math.BigDecimal getGovernment_fees_billed();
        Integer getEnrolments();
    }
}
