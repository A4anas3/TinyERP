package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Full lesson note DTO for OWNER, STAFF and INSTRUCTOR (includes internal staffNote).
 */
public record LessonNoteResponse(
        UUID id,
        UUID lessonId,
        String lessonNo,
        LocalDate lessonOn,
        Integer packageLessonNo,
        UUID learnerId,
        String learnerName,
        ProgressVehicleType vehicleType,
        UUID instructorId,
        String instructorName,
        LessonNoteStatus status,
        String practised,
        Integer overallRating,
        String nextFocus,
        String staffNote,
        List<SkillRatingResponse> skills,
        Instant writtenAt,
        String writtenByEmail,
        Long version
) {
    public record SkillRatingResponse(
            String skillCode,
            String skillName,
            int rating
    ) {
    }
}
