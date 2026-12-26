package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.LessonNote;
import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LessonNoteRepository extends JpaRepository<LessonNote, UUID> {

    Optional<LessonNote> findByLessonId(UUID lessonId);

    Page<LessonNote> findByInstructorIdAndStatus(UUID instructorId, LessonNoteStatus status, Pageable pageable);

    List<LessonNote> findTop5ByLearnerIdAndVehicleTypeAndStatusOrderByLessonOnDescWrittenAtDesc(
            UUID learnerId, ProgressVehicleType vehicleType, LessonNoteStatus status);

    List<LessonNote> findByLearnerId(UUID learnerId);

    List<LessonNote> findByStatus(LessonNoteStatus status);
}
