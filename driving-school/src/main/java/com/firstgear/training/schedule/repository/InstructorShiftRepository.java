package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.InstructorShift;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface InstructorShiftRepository extends JpaRepository<InstructorShift, UUID> {

    List<InstructorShift> findByInstructorIdOrderByDayOfWeekAscFromTimeAsc(UUID instructorId);

    @Modifying
    @Query("DELETE FROM InstructorShift s WHERE s.instructorId = :instructorId")
    void deleteByInstructorId(@Param("instructorId") UUID instructorId);

    @Query("""
            SELECT s FROM InstructorShift s
            WHERE s.instructorId IN :instructorIds
              AND s.validFrom <= :toDate
              AND (s.validTo IS NULL OR s.validTo >= :fromDate)
            ORDER BY s.instructorId, s.dayOfWeek, s.fromTime
            """)
    List<InstructorShift> findForInstructorsInDateRange(
            @Param("instructorIds") List<UUID> instructorIds,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );
}
