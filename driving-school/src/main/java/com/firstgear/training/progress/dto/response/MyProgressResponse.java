package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.util.List;
import java.util.UUID;

/**
 * Learner- and parent-safe progress view. Recent notes omit staffNote.
 */
public record MyProgressResponse(
        UUID learnerId,
        ProgressVehicleType vehicleType,
        int progressPercent,
        List<ProgressResponse.SkillProgressItem> skills,
        List<ProgressResponse.SkillProgressItem> needsWork,
        List<MyLessonNoteResponse> lastNotes,
        String nextFocus,
        ProgressResponse.ClassAttendanceSummary classAttendance,
        ReadinessResponse readiness
) {
}
