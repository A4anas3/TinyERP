package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LessonRepository extends JpaRepository<Lesson, UUID> {

    interface VehicleLoad {
        UUID getVehicleId();
        long getLessons();
    }

    @Query("""
        SELECT l.vehicleId AS vehicleId, COUNT(l) AS lessons FROM Lesson l
        WHERE l.lessonOn BETWEEN :start AND :end AND l.vehicleId IS NOT NULL
          AND l.status IN ('BOOKED', 'IN_PROGRESS', 'COMPLETED')
        GROUP BY l.vehicleId
        """)
    List<VehicleLoad> vehicleLoads(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query(value = "SELECT nextval('training.lesson_no_seq')", nativeQuery = true)
    long nextLessonSequence();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM Lesson l WHERE l.id = :id")
    Optional<Lesson> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM Lesson l WHERE l.id IN :ids ORDER BY l.id")
    List<Lesson> findAllByIdInForUpdate(@Param("ids") Collection<UUID> ids);

    /** Active/blocking lessons overlapping a range (for slot finding in memory — single query!). */
    @Query("""
            SELECT l FROM Lesson l
            WHERE l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')
              AND l.busyFromAt < :toAt
              AND l.busyToAt > :fromAt
            ORDER BY l.fromAt
            """)
    List<Lesson> findOccupyingInRange(@Param("fromAt") Instant fromAt, @Param("toAt") Instant toAt);

    /** Fresh value projection for clash check after acquiring PESSIMISTIC_WRITE locks. */
    @Query("""
            SELECT COUNT(l) > 0 FROM Lesson l
            WHERE l.instructorId = :instructorId
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')
              AND l.busyFromAt < :busyToAt
              AND l.busyToAt > :busyFromAt
              AND (:excludeId IS NULL OR l.id <> :excludeId)
            """)
    boolean existsInstructorClash(
            @Param("instructorId") UUID instructorId,
            @Param("busyFromAt") Instant busyFromAt,
            @Param("busyToAt") Instant busyToAt,
            @Param("excludeId") UUID excludeId
    );

    @Query("""
            SELECT COUNT(l) > 0 FROM Lesson l
            WHERE l.vehicleId = :vehicleId
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')
              AND l.busyFromAt < :busyToAt
              AND l.busyToAt > :busyFromAt
              AND (:excludeId IS NULL OR l.id <> :excludeId)
            """)
    boolean existsVehicleClash(
            @Param("vehicleId") UUID vehicleId,
            @Param("busyFromAt") Instant busyFromAt,
            @Param("busyToAt") Instant busyToAt,
            @Param("excludeId") UUID excludeId
    );

    @Query("""
            SELECT COUNT(l) > 0 FROM Lesson l
            WHERE l.learnerId = :learnerId
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')
              AND l.fromAt < :toAt
              AND l.toAt > :fromAt
              AND (:excludeId IS NULL OR l.id <> :excludeId)
            """)
    boolean existsLearnerClash(
            @Param("learnerId") UUID learnerId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt,
            @Param("excludeId") UUID excludeId
    );

    @Query(value = """
            SELECT COALESCE(SUM(
                CAST(EXTRACT(EPOCH FROM (l.busy_to_at - l.busy_from_at)) / 60 AS integer)
            ), 0)
            FROM training.lesson l
            WHERE l.instructor_id = :instructorId
              AND l.lesson_on = :lessonOn
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')
              AND (CAST(:excludeId AS uuid) IS NULL OR l.id <> CAST(:excludeId AS uuid))
            """, nativeQuery = true)
    int sumInstructorBusyMinutesOnDate(
            @Param("instructorId") UUID instructorId,
            @Param("lessonOn") LocalDate lessonOn,
            @Param("excludeId") UUID excludeId
    );

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.learnerId = :learnerId
              AND l.fromAt = :fromAt
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
            """)
    Optional<Lesson> findOpenByLearnerAndStart(@Param("learnerId") UUID learnerId, @Param("fromAt") Instant fromAt);

    @Query("""
            SELECT COUNT(l) FROM Lesson l
            WHERE l.learnerId = :learnerId
              AND l.lessonOn = :lessonOn
              AND l.kind IN ('PACKAGE', 'EXTRA')
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
            """)
    long countOpenLearnerLessonsOnDate(@Param("learnerId") UUID learnerId, @Param("lessonOn") LocalDate lessonOn);

    @Query("""
            SELECT COUNT(l) FROM Lesson l
            WHERE l.learnerId = :learnerId
              AND l.kind IN ('PACKAGE', 'EXTRA')
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
              AND l.fromAt > :now
            """)
    long countOpenFutureLearnerLessons(@Param("learnerId") UUID learnerId, @Param("now") Instant now);

    @Query("""
            SELECT COUNT(l) > 0 FROM Lesson l
            WHERE l.instructorId = :instructorId
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
              AND l.toAt > :now
            """)
    boolean hasFutureLessonsForInstructor(@Param("instructorId") UUID instructorId, @Param("now") Instant now);

    @Query("""
            SELECT COUNT(l) > 0 FROM Lesson l
            WHERE l.vehicleId = :vehicleId
              AND l.status IN ('BOOKED', 'IN_PROGRESS')
              AND l.toAt > :now
            """)
    boolean hasFutureLessonsForVehicle(@Param("vehicleId") UUID vehicleId, @Param("now") Instant now);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.instructorId = :instructorId
              AND l.status = 'BOOKED'
              AND l.busyFromAt < :toAt
              AND l.busyToAt > :fromAt
            ORDER BY l.fromAt
            """)
    List<Lesson> findBookedForInstructorOverlapping(
            @Param("instructorId") UUID instructorId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.vehicleId = :vehicleId
              AND l.status = 'BOOKED'
              AND l.busyFromAt < :toAt
              AND l.busyToAt > :fromAt
            ORDER BY CASE WHEN l.kind = 'TEST_DAY' THEN 0 ELSE 1 END, l.fromAt
            """)
    List<Lesson> findBookedForVehicleOverlapping(
            @Param("vehicleId") UUID vehicleId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.vehicleId = :vehicleId
              AND l.status = 'BOOKED'
              AND l.busyToAt > :fromAt
            ORDER BY CASE WHEN l.kind = 'TEST_DAY' THEN 0 ELSE 1 END, l.fromAt
            """)
    List<Lesson> findBookedForVehicleFrom(
            @Param("vehicleId") UUID vehicleId,
            @Param("fromAt") Instant fromAt
    );

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.packageId = :packageId
              AND l.kind = 'EXTRA'
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT')
            ORDER BY l.fromAt ASC
            """)
    List<Lesson> findOpenExtraLessonsForPackage(@Param("packageId") UUID packageId);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.packageId = :packageId
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT')
              AND l.fromAt > :now
            ORDER BY l.fromAt ASC
            """)
    List<Lesson> findFutureOpenLessonsForPackage(@Param("packageId") UUID packageId, @Param("now") Instant now);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.packageId = :packageId
              AND l.status = 'COMPLETED'
              AND l.kind IN ('PACKAGE', 'EXTRA')
            ORDER BY l.closedAt DESC
            """)
    List<Lesson> findCompletedForPackage(@Param("packageId") UUID packageId);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.enquiryId = :enquiryId
              AND l.kind = 'TRIAL'
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
            """)
    Optional<Lesson> findOpenTrialForEnquiry(@Param("enquiryId") UUID enquiryId);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.rtoTestId = :rtoTestId
              AND l.kind = 'TEST_DAY'
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
            """)
    Optional<Lesson> findOpenTestCarForRtoTest(@Param("rtoTestId") UUID rtoTestId);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.status = 'NEEDS_REASSIGNMENT'
            ORDER BY CASE WHEN l.kind = 'TEST_DAY' THEN 0 ELSE 1 END, l.fromAt ASC
            """)
    List<Lesson> findAllNeedsAttention();

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.status = 'NEEDS_REASSIGNMENT'
              AND l.fromAt BETWEEN :now AND :until
              AND l.reassignTries < :maxTries
            ORDER BY CASE WHEN l.kind = 'TEST_DAY' THEN 0 ELSE 1 END, l.fromAt ASC
            """)
    List<Lesson> findRetryableNeedsReassignment(
            @Param("now") Instant now,
            @Param("until") Instant until,
            @Param("maxTries") int maxTries
    );

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.lessonOn = :lessonOn
              AND l.status = 'BOOKED'
              AND l.confirmationStatus IN ('PENDING', 'NOT_REACHED')
            ORDER BY l.fromAt ASC
            """)
    List<Lesson> findUnconfirmedOnDate(@Param("lessonOn") LocalDate lessonOn);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.lessonOn = :lessonOn
              AND l.status = 'BOOKED'
            ORDER BY l.fromAt ASC
            """)
    List<Lesson> findBookedOnDate(@Param("lessonOn") LocalDate lessonOn);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.status IN ('BOOKED', 'IN_PROGRESS')
              AND l.toAt < :endedBefore
            ORDER BY l.toAt ASC
            """)
    List<Lesson> findUnclosedEndedBefore(@Param("endedBefore") Instant endedBefore);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.lessonOn BETWEEN :fromDate AND :toDate
            ORDER BY l.fromAt ASC
            """)
    List<Lesson> findAllInDateRange(@Param("fromDate") LocalDate fromDate, @Param("toDate") LocalDate toDate);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.instructorId = :instructorId
              AND l.lessonOn BETWEEN :fromDate AND :toDate
            ORDER BY l.fromAt ASC
            """)
    List<Lesson> findForInstructorInDateRange(
            @Param("instructorId") UUID instructorId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.learnerId = :learnerId
            ORDER BY l.fromAt DESC
            """)
    Page<Lesson> findByLearnerId(@Param("learnerId") UUID learnerId, Pageable pageable);

    @Query("""
            SELECT l FROM Lesson l
            WHERE l.learnerId = :learnerId
              AND l.kind IN ('PACKAGE', 'EXTRA', 'TEST_DAY')
            ORDER BY l.fromAt DESC
            """)
    Page<Lesson> findForParentView(@Param("learnerId") UUID learnerId, Pageable pageable);

    @Query("""
            SELECT l FROM Lesson l
            WHERE (:filterFromDate = false OR l.lessonOn >= :fromDate)
              AND (:filterToDate = false OR l.lessonOn <= :toDate)
              AND (:filterStatus = false OR l.status = :status)
              AND (:filterKind = false OR l.kind = :kind)
              AND (:filterLearner = false OR l.learnerId = :learnerId)
              AND (:filterInstructor = false OR l.instructorId = :instructorId)
              AND (:filterVehicle = false OR l.vehicleId = :vehicleId)
              AND (:filterConfirmation = false OR l.confirmationStatus = :confirmationStatus)
            """)
    Page<Lesson> search(
            @Param("filterFromDate") boolean filterFromDate,
            @Param("fromDate") LocalDate fromDate,
            @Param("filterToDate") boolean filterToDate,
            @Param("toDate") LocalDate toDate,
            @Param("filterStatus") boolean filterStatus,
            @Param("status") LessonStatus status,
            @Param("filterKind") boolean filterKind,
            @Param("kind") LessonKind kind,
            @Param("filterLearner") boolean filterLearner,
            @Param("learnerId") UUID learnerId,
            @Param("filterInstructor") boolean filterInstructor,
            @Param("instructorId") UUID instructorId,
            @Param("filterVehicle") boolean filterVehicle,
            @Param("vehicleId") UUID vehicleId,
            @Param("filterConfirmation") boolean filterConfirmation,
            @Param("confirmationStatus") ConfirmationStatus confirmationStatus,
            Pageable pageable
    );

    @Query("""
            SELECT COUNT(l) FROM Lesson l
            WHERE l.packageId = :packageId
              AND l.status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS')
            """)
    long countOpenByPackageId(@Param("packageId") UUID packageId);

    @Query("""
            SELECT COUNT(l) FROM Lesson l
            WHERE l.packageId = :packageId
              AND l.status = 'COMPLETED'
              AND l.kind IN ('PACKAGE', 'EXTRA')
            """)
    long countCompletedLessonsInPackage(@Param("packageId") UUID packageId);

    @Query("""
            SELECT l.instructorId FROM Lesson l
            WHERE l.learnerId = :learnerId
              AND l.status = 'COMPLETED'
              AND l.instructorId IS NOT NULL
            """)
    List<UUID> findInstructorIdsWhoTaughtLearner(@Param("learnerId") UUID learnerId);
}
