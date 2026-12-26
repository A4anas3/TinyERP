package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.LessonChangeLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface LessonChangeLogRepository extends JpaRepository<LessonChangeLog, UUID> {

    List<LessonChangeLog> findByLessonIdOrderByDoneAtDesc(UUID lessonId);

    @Query("SELECT COUNT(DISTINCT c.lessonId) FROM LessonChangeLog c WHERE c.sourceRef = :sourceRef")
    long countDistinctLessonsBySourceRef(@Param("sourceRef") String sourceRef);

    @Query("""
            SELECT COUNT(l) FROM Lesson l
            WHERE l.attentionRef = :sourceRef
              AND l.status = 'NEEDS_REASSIGNMENT'
            """)
    long countPendingByAttentionRef(@Param("sourceRef") String sourceRef);
}
