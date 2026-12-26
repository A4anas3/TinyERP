package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CallTaskRepository extends JpaRepository<CallTask, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM CallTask t WHERE t.id = :id")
    Optional<CallTask> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
            SELECT t FROM CallTask t
            WHERE t.lessonId = :lessonId
              AND t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
            """)
    Optional<CallTask> findOpenByLessonId(@Param("lessonId") UUID lessonId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT t FROM CallTask t
            WHERE t.lessonId = :lessonId
              AND t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
            """)
    Optional<CallTask> findOpenByLessonIdForUpdate(@Param("lessonId") UUID lessonId);

    @Query("""
            SELECT t FROM CallTask t
            WHERE t.learnerId = :learnerId
              AND t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
            """)
    List<CallTask> findOpenByLearnerId(@Param("learnerId") UUID learnerId);

    @Query("""
            SELECT t FROM CallTask t
            WHERE t.contactPhone = :phone
              AND t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
              AND t.id <> :excludeId
            ORDER BY t.priority ASC, t.lessonFromAt ASC
            """)
    List<CallTask> findOtherOpenByPhone(@Param("phone") String phone, @Param("excludeId") UUID excludeId);

    @Query(value = """
            SELECT * FROM training.call_task t
            WHERE t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
              AND t.next_call_at IS NOT NULL
              AND t.next_call_at <= :now
              AND (t.claimed_until IS NULL OR t.claimed_until <= :now OR lower(t.claimed_by_email) = lower(:callerEmail))
            ORDER BY t.priority ASC, t.next_call_at ASC, t.lesson_from_at ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    Optional<CallTask> claimNextDueTask(@Param("now") Instant now, @Param("callerEmail") String callerEmail);

    @Query("""
            SELECT t FROM CallTask t
            WHERE t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
              AND t.nextCallAt IS NOT NULL
              AND t.nextCallAt <= :now
              AND (t.claimedUntil IS NULL OR t.claimedUntil <= :now OR lower(t.claimedByEmail) = lower(:callerEmail))
              AND (:filterDate = false OR t.lessonOn = :date)
              AND (:filterStatus = false OR t.status = :status)
              AND (:filterType = false OR t.taskType = :taskType)
            """)
    Page<CallTask> findDue(
            @Param("now") Instant now,
            @Param("callerEmail") String callerEmail,
            @Param("filterDate") boolean filterDate,
            @Param("date") LocalDate date,
            @Param("filterStatus") boolean filterStatus,
            @Param("status") CallTaskStatus status,
            @Param("filterType") boolean filterType,
            @Param("taskType") CallTaskType taskType,
            Pageable pageable
    );

    @Query("""
            SELECT t FROM CallTask t
            WHERE (:filterDate = false OR t.lessonOn = :date)
              AND (:filterStatus = false OR t.status = :status)
              AND (:filterType = false OR t.taskType = :taskType)
            """)
    Page<CallTask> findAllFiltered(
            @Param("filterDate") boolean filterDate,
            @Param("date") LocalDate date,
            @Param("filterStatus") boolean filterStatus,
            @Param("status") CallTaskStatus status,
            @Param("filterType") boolean filterType,
            @Param("taskType") CallTaskType taskType,
            Pageable pageable
    );

    @Query("""
            SELECT t FROM CallTask t
            WHERE t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
              AND t.lessonFromAt < :before
            """)
    List<CallTask> findOpenForLessonsBefore(@Param("before") Instant before);

    @Query("""
            SELECT COUNT(t) FROM CallTask t
            WHERE t.status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED')
              AND t.dueAt < :now
            """)
    long countOverdue(@Param("now") Instant now);

    @Query("""
            SELECT t FROM CallTask t
            WHERE (:filterDate = false OR t.lessonOn = :date)
            """)
    List<CallTask> findForSummary(@Param("filterDate") boolean filterDate, @Param("date") LocalDate date);
}
