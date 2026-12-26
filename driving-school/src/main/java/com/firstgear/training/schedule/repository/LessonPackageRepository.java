package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.PackageStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LessonPackageRepository extends JpaRepository<LessonPackage, UUID> {

    Optional<LessonPackage> findByEnrolmentId(UUID enrolmentId);

    boolean existsByEnrolmentId(UUID enrolmentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM LessonPackage p WHERE p.id = :id")
    Optional<LessonPackage> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM LessonPackage p WHERE p.learnerId = :learnerId ORDER BY p.id")
    List<LessonPackage> findByLearnerIdForUpdate(@Param("learnerId") UUID learnerId);

    List<LessonPackage> findByLearnerIdOrderByActivatedAtDesc(UUID learnerId);

    @Query("SELECT p FROM LessonPackage p WHERE lower(p.learnerEmail) = lower(:email) ORDER BY p.activatedAt DESC")
    List<LessonPackage> findByLearnerEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT p FROM LessonPackage p WHERE lower(p.parentEmail) = lower(:email) ORDER BY p.activatedAt DESC")
    List<LessonPackage> findByParentEmailIgnoreCase(@Param("email") String email);

    @Query("""
            SELECT p FROM LessonPackage p
            WHERE p.learnerId = :learnerId
              AND p.vehicleType = :vehicleType
              AND p.status IN ('ACTIVE', 'COMPLETED')
            ORDER BY CASE WHEN p.status = 'ACTIVE' THEN 0 ELSE 1 END,
                     CASE WHEN (p.lessonsTotal - p.lessonsUsed - p.lessonsBooked) > 0 THEN 0 ELSE 1 END,
                     p.activatedAt DESC
            """)
    List<LessonPackage> findActiveOrCompletedByLearnerAndType(
            @Param("learnerId") UUID learnerId,
            @Param("vehicleType") TrainingVehicleType vehicleType
    );

    @Query("""
            SELECT p FROM LessonPackage p
            WHERE p.status = 'ACTIVE'
              AND p.lessonsUsed >= p.lessonsTotal
              AND p.lessonsBooked = 0
            """)
    List<LessonPackage> findFinishedActivePackages();

    @Query("""
            SELECT p FROM LessonPackage p
            WHERE (:filterLearner = false OR p.learnerId = :learnerId)
              AND (:filterStatus = false OR p.status = :status)
              AND (:withoutBooking = false OR (p.status = 'ACTIVE' AND p.lessonsBooked = 0 AND p.lessonsUsed < p.lessonsTotal))
            """)
    Page<LessonPackage> search(
            @Param("filterLearner") boolean filterLearner,
            @Param("learnerId") UUID learnerId,
            @Param("filterStatus") boolean filterStatus,
            @Param("status") PackageStatus status,
            @Param("withoutBooking") boolean withoutBooking,
            Pageable pageable
    );
}
