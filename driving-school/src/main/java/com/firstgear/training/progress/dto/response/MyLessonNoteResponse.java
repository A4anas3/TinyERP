package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Learner- and parent-safe lesson note DTO. Intentionally omits staffNote.
 */
public record MyLessonNoteResponse(
        UUID id,
        UUID lessonId,
        String lessonNo,
        LocalDate lessonOn,
        Integer packageLessonNo,
        ProgressVehicleType vehicleType,
        String instructorName,
        LessonNoteStatus status,
        String practised,
        Integer overallRating,
        String nextFocus,
        List<LessonNoteResponse.SkillRatingResponse> skills,
        Instant writtenAt
) {
}
