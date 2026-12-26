package com.firstgear.training.schedule.service;

import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.Lesson;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Scores candidate (instructor, vehicle) pairs for a slot according to rule 27.
 */
@Component
public class SlotRanker {

    public static final int SCORE_USUAL_INSTRUCTOR = 50;
    public static final int SCORE_TAUGHT_BEFORE = 20;
    public static final int SCORE_USUAL_VEHICLE = 20;
    public static final int SCORE_NO_SMALL_HOLE = 15;

    public int score(Instructor instructor,
                     BookableVehicle vehicle,
                     UUID usualInstructorId,
                     UUID usualVehicleId,
                     Set<UUID> taughtBeforeIds,
                     boolean leavesNoSmallHole) {
        int pts = 0;
        if (usualInstructorId != null && usualInstructorId.equals(instructor.getId())) {
            pts += SCORE_USUAL_INSTRUCTOR;
        } else if (taughtBeforeIds != null && taughtBeforeIds.contains(instructor.getId())) {
            pts += SCORE_TAUGHT_BEFORE;
        }
        if (usualVehicleId != null && usualVehicleId.equals(vehicle.getVehicleId())) {
            pts += SCORE_USUAL_VEHICLE;
        }
        if (leavesNoSmallHole) {
            pts += SCORE_NO_SMALL_HOLE;
        }
        return pts;
    }

    /**
     * Returns true if placing [busyFrom, busyTo) creates NO gap of 1..29 minutes beside any existing lesson
     * of this instructor on the same day.
     */
    public boolean leavesNoSmallHole(List<Lesson> instructorDayLessons, Instant busyFrom, Instant busyTo) {
        for (Lesson other : instructorDayLessons) {
            if (!other.getBusyToAt().isAfter(busyFrom)) {
                long gapMin = Duration.between(other.getBusyToAt(), busyFrom).toMinutes();
                if (gapMin >= 1 && gapMin < 30) {
                    return false;
                }
            } else if (!busyTo.isAfter(other.getBusyFromAt())) {
                long gapMin = Duration.between(busyTo, other.getBusyFromAt()).toMinutes();
                if (gapMin >= 1 && gapMin < 30) {
                    return false;
                }
            }
        }
        return true;
    }

    public Comparator<RankedCandidate> comparator() {
        return Comparator.comparingInt(RankedCandidate::score).reversed()
                .thenComparingInt(RankedCandidate::instructorMinutesThatDay)
                .thenComparing(c -> c.instructor().getCode())
                .thenComparing(c -> c.vehicle().getCode());
    }

    public record RankedCandidate(
            Instructor instructor,
            BookableVehicle vehicle,
            int score,
            int instructorMinutesThatDay,
            boolean noSmallHole
    ) {
    }
}
