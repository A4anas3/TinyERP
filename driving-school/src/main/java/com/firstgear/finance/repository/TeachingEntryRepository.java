package com.firstgear.finance.repository;

import com.firstgear.finance.entity.TeachingEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TeachingEntryRepository extends JpaRepository<TeachingEntry, UUID> {

    boolean existsByLessonId(UUID lessonId);

    Optional<TeachingEntry> findByLessonId(UUID lessonId);

    List<TeachingEntry> findByTaughtOnBetweenOrderByTaughtOnAsc(LocalDate fromDate, LocalDate toDate);

    List<TeachingEntry> findByInstructorIdAndTaughtOnBetweenOrderByTaughtOnAsc(
            UUID instructorId,
            LocalDate fromDate,
            LocalDate toDate
    );

    @Query("""
            SELECT t FROM TeachingEntry t
            WHERE LOWER(t.instructorEmail) = LOWER(:email)
              AND t.taughtOn BETWEEN :fromDate AND :toDate
            ORDER BY t.taughtOn ASC, t.createdAt ASC
            """)
    List<TeachingEntry> findByInstructorEmailAndTaughtOnBetween(
            @Param("email") String email,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT t FROM TeachingEntry t
            WHERE LOWER(t.instructorEmail) = LOWER(:email)
            ORDER BY t.taughtOn DESC
            """)
    List<TeachingEntry> findAnyByInstructorEmail(@Param("email") String email);

    @Query("""
            SELECT t FROM TeachingEntry t
            WHERE t.taughtOn <= :monthEnd
              AND t.payrollId IS NULL
            ORDER BY t.taughtOn ASC, t.createdAt ASC
            """)
    List<TeachingEntry> findUnpaidUpTo(@Param("monthEnd") LocalDate monthEnd);

    @Modifying
    @Query("""
            UPDATE TeachingEntry t
            SET t.payrollId = :payrollId,
                t.updatedAt = CURRENT_TIMESTAMP
            WHERE t.instructorId = :instructorId
              AND t.taughtOn <= :monthEnd
              AND t.payrollId IS NULL
            """)
    int assignPayrollIdUpTo(
            @Param("instructorId") UUID instructorId,
            @Param("monthEnd") LocalDate monthEnd,
            @Param("payrollId") UUID payrollId
    );

    @Query(value = """
            SELECT t.instructor_id AS instructor_id,
                   MAX(t.instructor_name) AS instructor_name,
                   COUNT(*) AS lessons_count,
                   COALESCE(SUM(t.minutes), 0) AS total_minutes,
                   COALESCE(SUM(t.amount), 0) AS total_amount
            FROM finance.teaching_entry t
            WHERE t.taught_on BETWEEN :fromDate AND :toDate
            GROUP BY t.instructor_id
            ORDER BY total_minutes DESC
            """, nativeQuery = true)
    List<InstructorHoursAggregate> aggregateHoursByInstructor(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    interface InstructorHoursAggregate {
        UUID getInstructor_id();
        String getInstructor_name();
        Long getLessons_count();
        Long getTotal_minutes();
        BigDecimal getTotal_amount();
    }
}
