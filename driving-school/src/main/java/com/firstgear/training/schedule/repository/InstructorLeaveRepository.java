package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.InstructorLeave;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface InstructorLeaveRepository extends JpaRepository<InstructorLeave, UUID> {

    List<InstructorLeave> findByInstructorIdOrderByFromAtDesc(UUID instructorId);

    @Query("""
            SELECT l FROM InstructorLeave l
            WHERE l.cancelledAt IS NULL
              AND l.instructorId IN :instructorIds
              AND l.fromAt < :toAt
              AND l.toAt > :fromAt
            ORDER BY l.fromAt
            """)
    List<InstructorLeave> findActiveOverlapping(
            @Param("instructorIds") List<UUID> instructorIds,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Query("""
            SELECT l FROM InstructorLeave l
            WHERE l.cancelledAt IS NULL
              AND l.fromAt < :toAt
              AND l.toAt > :fromAt
            ORDER BY l.fromAt
            """)
    List<InstructorLeave> findAllActiveOverlapping(
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Query("""
            SELECT COUNT(l) > 0 FROM InstructorLeave l
            WHERE l.cancelledAt IS NULL
              AND l.instructorId = :instructorId
              AND l.fromAt < :toAt
              AND l.toAt > :fromAt
            """)
    boolean existsActiveOverlap(
            @Param("instructorId") UUID instructorId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );
}
