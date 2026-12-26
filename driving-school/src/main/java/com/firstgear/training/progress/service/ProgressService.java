package com.firstgear.training.progress.service;

import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.progress.dto.response.LessonNoteResponse;
import com.firstgear.training.progress.dto.response.MyLessonNoteResponse;
import com.firstgear.training.progress.dto.response.MyProgressResponse;
import com.firstgear.training.progress.dto.response.ProgressResponse;
import com.firstgear.training.progress.dto.response.ReadinessResponse;
import com.firstgear.training.progress.entity.ClassBooking;
import com.firstgear.training.progress.entity.ClassBookingStatus;
import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.entity.LearnerSkill;
import com.firstgear.training.progress.entity.LessonNote;
import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.LessonSkill;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Readiness;
import com.firstgear.training.progress.entity.Skill;
import com.firstgear.training.progress.repository.ClassBookingRepository;
import com.firstgear.training.progress.repository.LearnerSkillRepository;
import com.firstgear.training.progress.repository.LessonNoteRepository;
import com.firstgear.training.progress.repository.LessonSkillRepository;
import com.firstgear.training.progress.repository.ReadinessRepository;
import com.firstgear.training.progress.repository.SkillRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ProgressService {

    private final SkillRepository skillRepository;
    private final LearnerSkillRepository learnerSkillRepository;
    private final LessonNoteRepository lessonNoteRepository;
    private final LessonSkillRepository lessonSkillRepository;
    private final ClassBookingRepository classBookingRepository;
    private final ReadinessRepository readinessRepository;
    private final ProgressSupport support;
    private final CurrentUserProvider currentUserProvider;

    public ProgressService(SkillRepository skillRepository,
                           LearnerSkillRepository learnerSkillRepository,
                           LessonNoteRepository lessonNoteRepository,
                           LessonSkillRepository lessonSkillRepository,
                           ClassBookingRepository classBookingRepository,
                           ReadinessRepository readinessRepository,
                           ProgressSupport support,
                           CurrentUserProvider currentUserProvider) {
        this.skillRepository = skillRepository;
        this.learnerSkillRepository = learnerSkillRepository;
        this.lessonNoteRepository = lessonNoteRepository;
        this.lessonSkillRepository = lessonSkillRepository;
        this.classBookingRepository = classBookingRepository;
        this.readinessRepository = readinessRepository;
        this.support = support;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional(readOnly = true)
    public ProgressResponse getLearnerProgress(UUID learnerId, ProgressVehicleType requestedVehicleType) {
        ProgressVehicleType vehicleType = resolveVehicleType(learnerId, requestedVehicleType);
        ComputedProgress computed = compute(learnerId, vehicleType);
        List<LessonNoteResponse> notes = computed.recentNotes().stream()
                .map(n -> LessonNoteService.toFullResponse(
                        n, computed.skillsByNoteId().getOrDefault(n.getId(), List.of())))
                .toList();
        return new ProgressResponse(
                learnerId,
                vehicleType,
                computed.progressPercent(),
                computed.skills(),
                computed.needsWork(),
                notes,
                computed.nextFocus(),
                computed.classAttendance(),
                computed.readiness()
        );
    }

    @Transactional(readOnly = true)
    public MyProgressResponse getMyProgress(ProgressVehicleType requestedVehicleType) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        ProgressVehicleType vehicleType = resolveVehicleType(learnerId, requestedVehicleType);
        return toMyProgressResponse(learnerId, vehicleType);
    }

    @Transactional(readOnly = true)
    public MyProgressResponse getChildProgress(UUID learnerId, ProgressVehicleType requestedVehicleType) {
        CurrentUser user = currentUserProvider.require();
        support.requireParentAccess(user, learnerId);
        ProgressVehicleType vehicleType = resolveVehicleType(learnerId, requestedVehicleType);
        return toMyProgressResponse(learnerId, vehicleType);
    }

    private MyProgressResponse toMyProgressResponse(UUID learnerId, ProgressVehicleType vehicleType) {
        ComputedProgress computed = compute(learnerId, vehicleType);
        List<MyLessonNoteResponse> safeNotes = computed.recentNotes().stream()
                .map(n -> LessonNoteService.toLearnerSafeResponse(
                        n, computed.skillsByNoteId().getOrDefault(n.getId(), List.of())))
                .toList();
        return new MyProgressResponse(
                learnerId,
                vehicleType,
                computed.progressPercent(),
                computed.skills(),
                computed.needsWork(),
                safeNotes,
                computed.nextFocus(),
                computed.classAttendance(),
                computed.readiness()
        );
    }

    private ComputedProgress compute(UUID learnerId, ProgressVehicleType vehicleType) {
        List<Skill> activeSkills = skillRepository.findByVehicleTypeAndActiveTrueOrderBySortOrderAscNameAsc(vehicleType);
        List<LearnerSkill> learnerSkills = learnerSkillRepository
                .findByLearnerIdAndVehicleTypeOrderBySortOrderAscSkillNameAsc(learnerId, vehicleType);
        Map<String, LearnerSkill> byCode = learnerSkills.stream()
                .collect(Collectors.toMap(LearnerSkill::getSkillCode, ls -> ls));

        List<ProgressResponse.SkillProgressItem> skillItems = new ArrayList<>();
        List<ProgressResponse.SkillProgressItem> needsWork = new ArrayList<>();
        int ratingSum = 0;

        for (Skill skill : activeSkills) {
            LearnerSkill ls = byCode.get(skill.getCode());
            ProgressResponse.SkillProgressItem item;
            if (ls != null) {
                ratingSum += ls.getLatestRating();
                item = new ProgressResponse.SkillProgressItem(
                        skill.getCode(),
                        skill.getName(),
                        skill.getSortOrder(),
                        ls.getLatestRating(),
                        ls.getPreviousRating(),
                        ls.getTimesPractised(),
                        ls.getLastPractisedOn(),
                        ls.getLastInstructorName()
                );
                if (ls.getLatestRating() <= 2) {
                    needsWork.add(item);
                }
            } else {
                item = new ProgressResponse.SkillProgressItem(
                        skill.getCode(), skill.getName(), skill.getSortOrder(), null, null, 0, null, null);
            }
            skillItems.add(item);
        }

        int progressPercent = activeSkills.isEmpty()
                ? 0
                : (int) Math.round((ratingSum * 100.0) / (activeSkills.size() * 4.0));

        List<LessonNote> recentNotes = lessonNoteRepository
                .findTop5ByLearnerIdAndVehicleTypeAndStatusOrderByLessonOnDescWrittenAtDesc(
                        learnerId, vehicleType, LessonNoteStatus.WRITTEN);
        List<UUID> noteIds = recentNotes.stream().map(LessonNote::getId).toList();
        Map<UUID, List<LessonSkill>> skillsByNoteId = noteIds.isEmpty()
                ? Map.of()
                : lessonSkillRepository.findByLessonNoteIdIn(noteIds).stream()
                        .collect(Collectors.groupingBy(LessonSkill::getLessonNoteId));

        String nextFocus = recentNotes.stream()
                .map(LessonNote::getNextFocus)
                .filter(f -> f != null && !f.isBlank())
                .findFirst()
                .orElse(null);

        List<ClassBooking> bookings = classBookingRepository.findByLearnerId(learnerId);
        long theoryAttended = count(bookings, ClassSessionType.THEORY, ClassBookingStatus.ATTENDED);
        long roadSignsAttended = count(bookings, ClassSessionType.ROAD_SIGNS, ClassBookingStatus.ATTENDED);
        long simAttended = count(bookings, ClassSessionType.SIMULATOR, ClassBookingStatus.ATTENDED);
        long simBooked = count(bookings, ClassSessionType.SIMULATOR, ClassBookingStatus.BOOKED);
        long simMissed = count(bookings, ClassSessionType.SIMULATOR, ClassBookingStatus.MISSED);
        int simTotal = support.findActivePackage(learnerId, vehicleType)
                .map(LessonQuery.PackageRef::simulatorSessions)
                .orElse(0);

        ProgressResponse.ClassAttendanceSummary attendance = new ProgressResponse.ClassAttendanceSummary(
                theoryAttended, roadSignsAttended, simAttended, simBooked, simMissed, simTotal);

        ReadinessResponse readiness = readinessRepository.findByLearnerIdAndVehicleType(learnerId, vehicleType)
                .map(ProgressService::toReadinessResponse)
                .orElse(null);

        return new ComputedProgress(progressPercent, skillItems, needsWork, recentNotes, skillsByNoteId,
                nextFocus, attendance, readiness);
    }

    private ProgressVehicleType resolveVehicleType(UUID learnerId, ProgressVehicleType requested) {
        if (requested != null) {
            return requested;
        }
        Optional<LessonQuery.PackageRef> car = support.findActivePackage(learnerId, ProgressVehicleType.CAR);
        if (car.isPresent()) {
            return ProgressVehicleType.CAR;
        }
        Optional<LessonQuery.PackageRef> scooter = support.findActivePackage(learnerId, ProgressVehicleType.SCOOTER);
        if (scooter.isPresent()) {
            return ProgressVehicleType.SCOOTER;
        }
        List<LessonNote> notes = lessonNoteRepository.findByLearnerId(learnerId);
        if (!notes.isEmpty()) {
            return notes.get(0).getVehicleType();
        }
        return ProgressVehicleType.CAR;
    }

    private static long count(List<ClassBooking> bookings, ClassSessionType type, ClassBookingStatus status) {
        return bookings.stream().filter(b -> b.getSessionType() == type && b.getStatus() == status).count();
    }

    public static ReadinessResponse toReadinessResponse(Readiness r) {
        return new ReadinessResponse(
                r.getLearnerId(), r.getLearnerName(), r.getLearnerPhone(), r.getVehicleType(),
                r.isMockReady(), r.getLastScorePercent(), r.getGoodInARow(), r.getTestsTaken(), r.getLastTestAt());
    }

    private record ComputedProgress(
            int progressPercent,
            List<ProgressResponse.SkillProgressItem> skills,
            List<ProgressResponse.SkillProgressItem> needsWork,
            List<LessonNote> recentNotes,
            Map<UUID, List<LessonSkill>> skillsByNoteId,
            String nextFocus,
            ProgressResponse.ClassAttendanceSummary classAttendance,
            ReadinessResponse readiness
    ) {
    }
}
