package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.ClassSession;
import com.firstgear.training.progress.entity.ClassSessionStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface ClassSessionRepository extends JpaRepository<ClassSession, UUID>, JpaSpecificationExecutor<ClassSession> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM ClassSession s WHERE s.id = :id")
    Optional<ClassSession> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
            SELECT COUNT(s) > 0 FROM ClassSession s
            WHERE s.status = :status
              AND s.room = :room
              AND s.startsAt < :endsAt
              AND s.endsAt > :startsAt
            """)
    boolean existsRoomOverlap(
            @Param("status") ClassSessionStatus status,
            @Param("room") String room,
            @Param("startsAt") Instant startsAt,
            @Param("endsAt") Instant endsAt
    );

    @Query("""
            SELECT COUNT(s) > 0 FROM ClassSession s
            WHERE s.status = :status
              AND s.teacherInstructorId = :teacherInstructorId
              AND s.startsAt < :endsAt
              AND s.endsAt > :startsAt
            """)
    boolean existsTeacherOverlap(
            @Param("status") ClassSessionStatus status,
            @Param("teacherInstructorId") UUID teacherInstructorId,
            @Param("startsAt") Instant startsAt,
            @Param("endsAt") Instant endsAt
    );
}
