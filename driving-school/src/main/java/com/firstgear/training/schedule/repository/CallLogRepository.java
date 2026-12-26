package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.CallLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CallLogRepository extends JpaRepository<CallLog, UUID> {

    Optional<CallLog> findByRequestKey(String requestKey);

    List<CallLog> findByLessonIdOrderByCalledAtDesc(UUID lessonId);

    List<CallLog> findByCallTaskIdOrderByCalledAtDesc(UUID callTaskId);

    @Query("""
            SELECT l FROM CallLog l
            WHERE (:filterFrom = false OR l.calledAt >= :fromAt)
              AND (:filterTo = false OR l.calledAt <= :toAt)
              AND (cast(:calledBy as String) IS NULL OR cast(:calledBy as String) = '' OR lower(l.calledByEmail) = lower(cast(:calledBy as String)))
              AND (:filterLesson = false OR l.lessonId = :lessonId)
            """)
    Page<CallLog> search(
            @Param("filterFrom") boolean filterFrom,
            @Param("fromAt") Instant fromAt,
            @Param("filterTo") boolean filterTo,
            @Param("toAt") Instant toAt,
            @Param("calledBy") String calledBy,
            @Param("filterLesson") boolean filterLesson,
            @Param("lessonId") UUID lessonId,
            Pageable pageable
    );
}
