package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.LessonSkill;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface LessonSkillRepository extends JpaRepository<LessonSkill, UUID> {

    List<LessonSkill> findByLessonNoteIdOrderBySkillNameAsc(UUID lessonNoteId);

    List<LessonSkill> findByLessonNoteIdIn(Collection<UUID> lessonNoteIds);

    @Query("""
            SELECT ls FROM LessonSkill ls
            WHERE ls.learnerId = :learnerId
              AND ls.vehicleType = :vehicleType
              AND ls.skillCode IN :skillCodes
            ORDER BY ls.skillCode ASC, ls.lessonOn DESC, ls.createdAt DESC
            """)
    List<LessonSkill> findHistoryForSkills(
            @Param("learnerId") UUID learnerId,
            @Param("vehicleType") ProgressVehicleType vehicleType,
            @Param("skillCodes") Collection<String> skillCodes
    );
}
