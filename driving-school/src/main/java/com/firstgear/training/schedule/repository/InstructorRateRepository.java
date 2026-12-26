package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.InstructorRate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstructorRateRepository extends JpaRepository<InstructorRate, UUID> {

    List<InstructorRate> findByInstructorIdOrderByFromDateDesc(UUID instructorId);

    Optional<InstructorRate> findByInstructorIdAndFromDate(UUID instructorId, LocalDate fromDate);

    @Query("""
            SELECT r FROM InstructorRate r
            WHERE r.instructorId = :instructorId AND r.fromDate <= :onDate
            ORDER BY r.fromDate DESC
            LIMIT 1
            """)
    Optional<InstructorRate> findEffectiveRate(@Param("instructorId") UUID instructorId,
                                               @Param("onDate") LocalDate onDate);

    @Query("""
            SELECT r FROM InstructorRate r
            WHERE r.instructorId IN :instructorIds AND r.fromDate <= :maxDate
            ORDER BY r.instructorId, r.fromDate DESC
            """)
    List<InstructorRate> findRatesForInstructorsUpTo(@Param("instructorIds") List<UUID> instructorIds,
                                                     @Param("maxDate") LocalDate maxDate);
}
