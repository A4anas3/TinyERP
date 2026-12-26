package com.firstgear.training.schedule.mapper;

import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.response.BookableVehicleResponse;
import com.firstgear.training.schedule.dto.response.CallLogResponse;
import com.firstgear.training.schedule.dto.response.CallTaskSummaryResponse;
import com.firstgear.training.schedule.dto.response.ChildLessonResponse;
import com.firstgear.training.schedule.dto.response.InstructorDetailResponse;
import com.firstgear.training.schedule.dto.response.InstructorLessonResponse;
import com.firstgear.training.schedule.dto.response.InstructorRateResponse;
import com.firstgear.training.schedule.dto.response.InstructorSummaryResponse;
import com.firstgear.training.schedule.dto.response.LeaveResponse;
import com.firstgear.training.schedule.dto.response.LessonDetailResponse;
import com.firstgear.training.schedule.dto.response.LessonSummaryResponse;
import com.firstgear.training.schedule.dto.response.MyLessonResponse;
import com.firstgear.training.schedule.dto.response.MyPackageResponse;
import com.firstgear.training.schedule.dto.response.PackageDetailResponse;
import com.firstgear.training.schedule.dto.response.PackageSummaryResponse;
import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.CallLog;
import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorLeave;
import com.firstgear.training.schedule.entity.InstructorRate;
import com.firstgear.training.schedule.entity.InstructorShift;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.VehicleBlock;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

@Component
public class TrainingMapper {

    public InstructorSummaryResponse toInstructorSummary(Instructor i) {
        return new InstructorSummaryResponse(
                i.getId(), i.getCode(), i.getFullName(), i.getPhone(), i.getEmail(),
                i.getGender(), i.isCanTeachCar(), i.isCanTeachScooter(),
                i.getMaxMinutesPerDay(), i.isHasRate(), i.getJoinedOn(), i.isActive(),
                safeVersion(i.getVersion())
        );
    }

    public InstructorDetailResponse toInstructorDetail(Instructor i, List<InstructorShift> shifts) {
        List<InstructorDetailResponse.ShiftResponse> shiftDtos = shifts.stream()
                .map(s -> new InstructorDetailResponse.ShiftResponse(
                        s.getId(), s.getDayOfWeek(), s.getShiftName(),
                        s.getFromTime(), s.getToTime(), s.getValidFrom(), s.getValidTo()
                ))
                .toList();
        return new InstructorDetailResponse(
                i.getId(), i.getCode(), i.getFullName(), i.getPhone(), i.getEmail(),
                i.getGender(), i.isCanTeachCar(), i.isCanTeachScooter(),
                i.getMaxMinutesPerDay(), i.isHasRate(), i.getJoinedOn(), i.isActive(),
                shiftDtos, i.getCreatedAt(), i.getUpdatedAt(), safeVersion(i.getVersion())
        );
    }

    public InstructorRateResponse toRateResponse(InstructorRate r) {
        return new InstructorRateResponse(
                r.getId(), r.getInstructorId(), r.getInstructorName(),
                r.getHourlyRate(), r.getFromDate(), r.getCreatedAt()
        );
    }

    public LeaveResponse toLeaveResponse(InstructorLeave l, List<LeaveResponse.AffectedClassHold> affectedClasses) {
        return new LeaveResponse(
                l.getId(), l.getInstructorId(), l.getInstructorName(), l.getLeaveType(),
                l.getFromAt(), l.getToAt(), l.getNote(),
                l.getLessonsAffected(), l.getLessonsMoved(), l.getLessonsPending(),
                l.getCancelledAt(), l.getCancelledByEmail(),
                affectedClasses == null ? List.of() : affectedClasses,
                safeVersion(l.getVersion())
        );
    }

    public BookableVehicleResponse toBookableVehicleResponse(BookableVehicle v, VehicleBlock activeBlock) {
        return new BookableVehicleResponse(
                v.getVehicleId(), v.getCode(), v.getRegistrationNo(), v.getVehicleType(),
                v.getMake(), v.getModel(), v.getTransmission(), v.isDualControl(),
                v.getStatus(), v.isBookable(),
                activeBlock != null,
                activeBlock == null ? null : activeBlock.getReason(),
                activeBlock == null ? null : activeBlock.getUntilAt()
        );
    }

    public PackageSummaryResponse toPackageSummary(LessonPackage p) {
        return new PackageSummaryResponse(
                p.getId(), p.getEnrolmentId(), p.getEnrolmentNo(),
                p.getLearnerId(), p.getLearnerName(), p.getLearnerPhone(),
                p.getCourseCode(), p.getCourseName(), p.getVehicleType(),
                p.getLessonMinutes(), p.getLessonsTotal(), p.getLessonsUsed(), p.getLessonsBooked(),
                p.lessonsLeftToBook(), p.getLateCancelCount(), p.getNoShowCount(),
                p.isPickupRequired(), p.isWantsWomanInstructor(),
                p.isHasLearnerLicence(), p.getLlExpiresOn(),
                p.getUsualInstructorName(), p.getUsualVehicleCode(), p.getLastLessonOn(),
                p.getExtraLessonPrice(), p.getStatus(), safeVersion(p.getVersion())
        );
    }

    public PackageDetailResponse toPackageDetail(LessonPackage p) {
        return new PackageDetailResponse(
                p.getId(), p.getEnrolmentId(), p.getEnrolmentNo(),
                p.getLearnerId(), p.getLearnerName(), p.getLearnerPhone(), p.getLearnerEmail(),
                p.getParentName(), p.getParentPhone(), p.getParentEmail(), p.isParentCanView(),
                p.getCourseCode(), p.getCourseName(), p.getVehicleType(),
                p.getLessonMinutes(), p.getLessonsTotal(), p.getLessonsUsed(), p.getLessonsBooked(),
                p.lessonsLeftToBook(), p.getLateCancelCount(), p.getNoShowCount(),
                p.getSimulatorSessions(), p.isIncludesTheory(), p.isIncludesRoadSigns(), p.isIncludesTestCar(),
                p.getExtraLessonPrice(), p.isPickupRequired(), p.getPickupAddress(), p.getPickupArea(),
                p.getPickupLat(), p.getPickupLng(), p.isWantsWomanInstructor(),
                toList(p.getPreferredDays()), p.getPreferredTimeFrom(), p.getPreferredTimeTo(),
                p.isHasLearnerLicence(), p.getLlNumber(), p.getLlExpiresOn(), p.isHasDrivingLicence(),
                p.getUsualInstructorId(), p.getUsualInstructorName(),
                p.getUsualVehicleId(), p.getUsualVehicleCode(), p.getLastLessonOn(),
                p.getStatus(), p.getActivatedAt(), safeVersion(p.getVersion())
        );
    }

    public MyPackageResponse toMyPackage(LessonPackage p) {
        return new MyPackageResponse(
                p.getId(), p.getCourseCode(), p.getCourseName(), p.getVehicleType(),
                p.getLessonMinutes(), p.getLessonsTotal(), p.getLessonsUsed(), p.getLessonsBooked(),
                p.lessonsLeftToBook(), p.getLateCancelCount(), p.getNoShowCount(),
                p.getSimulatorSessions(), p.isIncludesTheory(), p.isIncludesRoadSigns(), p.isIncludesTestCar(),
                p.getExtraLessonPrice(), p.isPickupRequired(), p.getPickupAddress(), p.isWantsWomanInstructor(),
                toList(p.getPreferredDays()), p.getPreferredTimeFrom(), p.getPreferredTimeTo(),
                p.isHasLearnerLicence(), p.getLlExpiresOn(),
                p.getUsualInstructorName(), p.getUsualVehicleCode(), p.getStatus(), safeVersion(p.getVersion())
        );
    }

    public LessonSummaryResponse toLessonSummary(Lesson l) {
        return new LessonSummaryResponse(
                l.getId(), l.getLessonNo(), l.getKind(), l.getStatus(),
                l.getPackageId(), l.getLearnerId(), l.getLearnerName(), l.getLearnerPhone(),
                l.getCourseCode(), l.getVehicleType(),
                l.getInstructorId(), l.getInstructorName(),
                l.getVehicleId(), l.getVehicleCode(), l.getRegistrationNo(),
                l.getLessonOn(), l.getFromAt(), l.getToAt(), l.getBusyFromAt(), l.getBusyToAt(),
                l.getLessonMinutes(), l.isPickupRequired(), l.getPickupAddress(),
                l.getBookedVia(), l.getChargeAmount(),
                l.getConfirmationStatus(), l.getConfirmedAt(), l.getConfirmedVia(),
                l.getCallAttempts(), l.getLastCallAt(), l.getLastCallOutcome(),
                l.getPackageLessonNo(), l.getAttentionReason(), l.getAttentionRef(),
                l.getReassignTries(), safeVersion(l.getVersion())
        );
    }

    public LessonDetailResponse toLessonDetail(Lesson l, List<LessonChangeLog> logs, List<CallLog> calls) {
        List<LessonDetailResponse.ChangeLogItem> logItems = logs.stream()
                .map(c -> new LessonDetailResponse.ChangeLogItem(
                        c.getId(), c.getAction(), c.getOldValue(), c.getNewValue(),
                        c.getReason(), c.getSourceRef(), c.getDoneByEmail(), c.getDoneAt()
                ))
                .toList();
        List<CallLogResponse> callItems = calls.stream().map(this::toCallLogResponse).toList();
        return new LessonDetailResponse(
                l.getId(), l.getLessonNo(), l.getKind(), l.getStatus(),
                l.getPackageId(), l.getEnrolmentId(), l.getEnquiryId(), l.getRtoTestId(),
                l.getLearnerId(), l.getLearnerName(), l.getLearnerPhone(), l.getLearnerEmail(),
                l.getCourseCode(), l.getCourseName(), l.getVehicleType(),
                l.getInstructorId(), l.getInstructorName(), l.getInstructorPhone(),
                l.getVehicleId(), l.getVehicleCode(), l.getRegistrationNo(),
                l.getLessonOn(), l.getFromAt(), l.getToAt(), l.getBusyFromAt(), l.getBusyToAt(),
                l.getLessonMinutes(), l.isPickupRequired(), l.getPickupAddress(), l.getPickupArea(),
                l.getPickupLat(), l.getPickupLng(),
                l.getBookedVia(), l.getChargeAmount(),
                l.getConfirmationStatus(), l.getConfirmedAt(), l.getConfirmedVia(), l.getConfirmedByEmail(),
                l.getCallAttempts(), l.getLastCallAt(), l.getLastCallOutcome(),
                l.getStartedAt(), l.getEndedAt(), l.getTaughtMinutes(),
                l.getStartKm(), l.getEndKm(), l.getPackageLessonNo(), l.getTrialFeedback(),
                l.getAttentionReason(), l.getAttentionRef(), l.getReassignTries(),
                l.getCancelledAt(), l.getCancelledBy(), l.getCancelReason(),
                l.isLateWaived(), l.getWaiveReason(), l.getMovedFromLessonId(),
                l.getClosedAt(), l.getClosedByEmail(),
                logItems, callItems, l.getCreatedAt(), l.getUpdatedAt(), safeVersion(l.getVersion())
        );
    }

    public MyLessonResponse toMyLesson(Lesson l, int lateCancelHours, Instant now) {
        boolean isOpen = l.getStatus() == LessonStatus.BOOKED || l.getStatus() == LessonStatus.NEEDS_REASSIGNMENT;
        boolean freeCancel = isOpen && !now.plus(Duration.ofHours(lateCancelHours)).isAfter(l.getFromAt());
        boolean canConfirm = l.getStatus() == LessonStatus.BOOKED
                && l.getConfirmationStatus() != ConfirmationStatus.CONFIRMED
                && l.getFromAt().isAfter(now);
        boolean countsIfCancelled = l.getStatus() == LessonStatus.BOOKED && !freeCancel;
        return new MyLessonResponse(
                l.getId(), l.getLessonNo(), l.getKind(), l.getStatus(),
                l.getCourseName(), l.getVehicleType(),
                l.getInstructorName(), l.getInstructorPhone(),
                l.getVehicleCode(), l.getRegistrationNo(),
                l.getLessonOn(), l.getFromAt(), l.getToAt(),
                l.isPickupRequired() ? l.getBusyFromAt() : null,
                l.isPickupRequired(), l.getPickupAddress(),
                l.getLessonMinutes(), l.getChargeAmount(),
                l.getConfirmationStatus(), l.getPackageLessonNo(),
                canConfirm, freeCancel, countsIfCancelled, safeVersion(l.getVersion())
        );
    }

    public ChildLessonResponse toChildLesson(Lesson l) {
        return new ChildLessonResponse(
                l.getId(), l.getLessonNo(), l.getKind(), l.getStatus(),
                l.getCourseName(), l.getVehicleType(), l.getInstructorName(),
                l.getLessonOn(), l.getFromAt(), l.getToAt(),
                l.getLessonMinutes(), l.getPackageLessonNo()
        );
    }

    /**
     * Privacy rule 87: instructors see learner phone and pickup address ONLY for today and tomorrow.
     */
    public InstructorLessonResponse toInstructorLesson(Lesson l, Integer packageLessonsTotal) {
        LocalDate today = BusinessTime.today();
        boolean showContact = !l.getLessonOn().isBefore(today) && !l.getLessonOn().isAfter(today.plusDays(1));
        return new InstructorLessonResponse(
                l.getId(), l.getLessonNo(), l.getKind(), l.getStatus(),
                l.getLearnerId(), l.getLearnerName(),
                showContact ? l.getLearnerPhone() : null,
                l.getCourseName(), l.getVehicleType(),
                l.getVehicleCode(), l.getRegistrationNo(),
                l.getLessonOn(), l.getFromAt(), l.getToAt(), l.getBusyFromAt(), l.getBusyToAt(),
                l.getLessonMinutes(), l.isPickupRequired(),
                showContact ? l.getPickupAddress() : null,
                l.getConfirmationStatus(), l.getPackageLessonNo(), packageLessonsTotal,
                l.getStartKm(), l.getEndKm(), l.getStartedAt(), l.getEndedAt(),
                safeVersion(l.getVersion())
        );
    }

    public CallTaskSummaryResponse toCallTaskSummary(CallTask t, Instant now) {
        boolean overdue = t.isOpen() && t.getDueAt().isBefore(now);
        return new CallTaskSummaryResponse(
                t.getId(), t.getLessonId(), t.getLessonNo(), t.getLessonKind(),
                t.getLessonOn(), t.getLessonFromAt(),
                t.getContactName(), t.getContactPhone(),
                t.getOtherContactName(), t.getOtherContactPhone(),
                t.getInstructorName(), t.getVehicleCode(), t.getPickupAddress(),
                t.getTaskType(), t.getReasonText(), t.getPriority(), t.getStatus(),
                t.getDueAt(), t.getNextCallAt(), overdue,
                t.getAttempts(), t.isWrongNumber(),
                t.getClaimedByEmail(), t.getClaimedUntil(),
                t.getLastCalledAt(), t.getLastOutcome(), t.getLastNote(),
                safeVersion(t.getVersion())
        );
    }

    public CallLogResponse toCallLogResponse(CallLog c) {
        return new CallLogResponse(
                c.getId(), c.getCallTaskId(), c.getLessonId(), c.getLessonNo(),
                c.getContactName(), c.getPhoneCalled(), c.getAttemptNo(),
                c.getCalledByEmail(), c.getCalledAt(), c.getSpokeTo(), c.getOutcome(),
                c.getNote(), c.getCallbackAt(), c.getOldFromAt(), c.getNewFromAt(),
                c.isCountedAsUsed()
        );
    }

    private static List<String> toList(String[] arr) {
        return arr == null ? List.of() : Arrays.asList(arr);
    }

    private static long safeVersion(Long v) {
        return v == null ? 0L : v;
    }
}
