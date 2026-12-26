package com.firstgear.finance.repository;

import com.firstgear.finance.entity.InvoiceLine;
import com.firstgear.finance.entity.InvoiceStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface InvoiceLineRepository extends JpaRepository<InvoiceLine, UUID> {

    List<InvoiceLine> findByInvoiceIdOrderByCreatedAtAsc(UUID invoiceId);

    @Modifying
    @Query("UPDATE InvoiceLine l SET l.invoiceStatus = :status, l.updatedAt = CURRENT_TIMESTAMP WHERE l.invoiceId = :invoiceId")
    int updateStatusByInvoiceId(@Param("invoiceId") UUID invoiceId, @Param("status") InvoiceStatus status);

    @Query(value = """
            SELECT l.issued_on AS summary_on,
                   COALESCE(l.course_code, 'GENERAL') AS course_code,
                   COALESCE(MAX(l.course_name), COALESCE(l.course_code, 'GENERAL')) AS course_name,
                   l.income_type AS income_type,
                   COUNT(*) FILTER (WHERE l.income_type IN ('COURSE_FEE', 'REFRESHER'))::int AS enrolments,
                   COALESCE(SUM(CASE WHEN l.income_type = 'GOVERNMENT_FEE' THEN 0 ELSE l.taxable_amount END), 0) AS billed_net
            FROM finance.invoice_line l
            WHERE l.invoice_status NOT IN ('DRAFT', 'CANCELLED')
              AND l.issued_on BETWEEN :fromDate AND :toDate
            GROUP BY l.issued_on, COALESCE(l.course_code, 'GENERAL'), l.income_type
            """, nativeQuery = true)
    List<DailyCourseLineAggregate> aggregateDailyCourseLines(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query(value = """
            SELECT l.income_type AS income_type,
                   COALESCE(SUM(l.taxable_amount), 0) AS taxable_amount,
                   COALESCE(SUM(l.cgst_amount), 0) AS cgst_amount,
                   COALESCE(SUM(l.sgst_amount), 0) AS sgst_amount,
                   COALESCE(SUM(l.gst_amount), 0) AS gst_amount,
                   COALESCE(SUM(l.line_total), 0) AS line_total
            FROM finance.invoice_line l
            WHERE l.invoice_status NOT IN ('DRAFT', 'CANCELLED')
              AND l.issued_on BETWEEN :fromDate AND :toDate
            GROUP BY l.income_type
            ORDER BY l.income_type
            """, nativeQuery = true)
    List<GstLineAggregate> aggregateByIncomeTypeForGst(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    interface DailyCourseLineAggregate {
        LocalDate getSummary_on();
        String getCourse_code();
        String getCourse_name();
        String getIncome_type();
        Integer getEnrolments();
        BigDecimal getBilled_net();
    }

    interface GstLineAggregate {
        String getIncome_type();
        BigDecimal getTaxable_amount();
        BigDecimal getCgst_amount();
        BigDecimal getSgst_amount();
        BigDecimal getGst_amount();
        BigDecimal getLine_total();
    }
}
