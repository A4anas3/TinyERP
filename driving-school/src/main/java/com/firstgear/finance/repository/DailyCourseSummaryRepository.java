package com.firstgear.finance.repository;

import com.firstgear.finance.entity.DailyCourseSummary;
import com.firstgear.finance.entity.IncomeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DailyCourseSummaryRepository extends JpaRepository<DailyCourseSummary, UUID> {

    Optional<DailyCourseSummary> findBySummaryOnAndCourseCodeAndIncomeType(
            LocalDate summaryOn,
            String courseCode,
            IncomeType incomeType
    );

    List<DailyCourseSummary> findBySummaryOnBetween(LocalDate fromDate, LocalDate toDate);

    @Modifying
    @Query(value = """
            INSERT INTO finance.daily_course_summary (summary_on, course_code, course_name, income_type, enrolments, billed_net, created_at, updated_at, version)
            VALUES (:summaryOn, :courseCode, :courseName, :incomeType, :enrolments, :billedNet, now(), now(), 0)
            ON CONFLICT (summary_on, course_code, income_type)
            DO UPDATE SET
                course_name = EXCLUDED.course_name,
                enrolments = finance.daily_course_summary.enrolments + EXCLUDED.enrolments,
                billed_net = finance.daily_course_summary.billed_net + EXCLUDED.billed_net,
                updated_at = now()
            """, nativeQuery = true)
    void upsertAdd(
            @Param("summaryOn") LocalDate summaryOn,
            @Param("courseCode") String courseCode,
            @Param("courseName") String courseName,
            @Param("incomeType") String incomeType,
            @Param("enrolments") int enrolments,
            @Param("billedNet") BigDecimal billedNet
    );

    @Modifying
    @Query(value = "DELETE FROM finance.daily_course_summary WHERE summary_on BETWEEN :fromDate AND :toDate", nativeQuery = true)
    void deleteBySummaryOnBetween(@Param("fromDate") LocalDate fromDate, @Param("toDate") LocalDate toDate);
}
