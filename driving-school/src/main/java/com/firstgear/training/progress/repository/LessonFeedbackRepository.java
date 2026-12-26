package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.LessonFeedback;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LessonFeedbackRepository extends JpaRepository<LessonFeedback, UUID>, JpaSpecificationExecutor<LessonFeedback> {

    Optional<LessonFeedback> findByLessonId(UUID lessonId);

    boolean existsByLessonId(UUID lessonId);

    List<LessonFeedback> findByLearnerId(UUID learnerId);
}
