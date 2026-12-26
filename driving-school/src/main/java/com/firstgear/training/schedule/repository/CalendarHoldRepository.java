package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.CalendarHold;
import com.firstgear.training.schedule.entity.HoldPersonType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface CalendarHoldRepository extends JpaRepository<CalendarHold, UUID> {

    @Query("""
            SELECT h FROM CalendarHold h
            WHERE h.fromAt < :toAt
              AND h.toAt > :fromAt
            ORDER BY h.fromAt
            """)
    List<CalendarHold> findOverlapping(@Param("fromAt") Instant fromAt, @Param("toAt") Instant toAt);

    @Query("""
            SELECT COUNT(h) > 0 FROM CalendarHold h
            WHERE h.personType = :personType
              AND h.personId = :personId
              AND h.fromAt < :toAt
              AND h.toAt > :fromAt
              AND (:excludeSourceRef IS NULL OR h.sourceRef <> :excludeSourceRef)
            """)
    boolean existsOverlap(
            @Param("personType") HoldPersonType personType,
            @Param("personId") UUID personId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt,
            @Param("excludeSourceRef") String excludeSourceRef
    );

    @Query("""
            SELECT h FROM CalendarHold h
            WHERE h.personType = 'INSTRUCTOR'
              AND h.personId = :instructorId
              AND h.fromAt < :toAt
              AND h.toAt > :fromAt
            ORDER BY h.fromAt
            """)
    List<CalendarHold> findInstructorHoldsOverlapping(
            @Param("instructorId") UUID instructorId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Modifying
    @Query("DELETE FROM CalendarHold h WHERE h.personType = :personType AND h.personId = :personId AND h.sourceRef = :sourceRef")
    void deleteByPersonAndSourceRef(
            @Param("personType") HoldPersonType personType,
            @Param("personId") UUID personId,
            @Param("sourceRef") String sourceRef
    );

    @Modifying
    @Query("DELETE FROM CalendarHold h WHERE h.sourceRef = :sourceRef")
    void deleteAllBySourceRef(@Param("sourceRef") String sourceRef);
}
