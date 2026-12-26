package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Staff and instructor progress view (includes staffNote on recent notes).
 */
public record ProgressResponse(
        UUID learnerId,
        ProgressVehicleType vehicleType,
        int progressPercent,
        List<SkillProgressItem> skills,
        List<SkillProgressItem> needsWork,
        List<LessonNoteResponse> lastNotes,
        String nextFocus,
        ClassAttendanceSummary classAttendance,
        ReadinessResponse readiness
) {
    public record SkillProgressItem(
            String skillCode,
            String skillName,
            int sortOrder,
            Integer latestRating,
            Integer previousRating,
            int timesPractised,
            LocalDate lastPractisedOn,
            String lastInstructorName
    ) {
    }

    public record ClassAttendanceSummary(
            long theoryAttended,
            long roadSignsAttended,
            long simulatorAttended,
            long simulatorBooked,
            long simulatorMissed,
            int simulatorTotal
    ) {
    }
}
