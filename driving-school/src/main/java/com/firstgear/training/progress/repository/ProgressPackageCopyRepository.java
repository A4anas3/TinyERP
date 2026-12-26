package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.ProgressPackageCopy;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProgressPackageCopyRepository extends JpaRepository<ProgressPackageCopy, UUID> {

    Optional<ProgressPackageCopy> findByEnrolmentId(UUID enrolmentId);

    List<ProgressPackageCopy> findByLearnerId(UUID learnerId);

    @Query("""
            SELECT p FROM ProgressPackageCopy p
            WHERE p.learnerId = :learnerId
              AND p.vehicleType = :vehicleType
              AND p.status <> 'CANCELLED'
            ORDER BY CASE WHEN p.status = 'ACTIVE' THEN 0 ELSE 1 END, p.activatedAt DESC
            """)
    List<ProgressPackageCopy> findEligibleByLearnerAndVehicle(
            @Param("learnerId") UUID learnerId,
            @Param("vehicleType") ProgressVehicleType vehicleType
    );

    @Query("""
            SELECT p FROM ProgressPackageCopy p
            WHERE p.learnerEmail IS NOT NULL
              AND lower(p.learnerEmail) = lower(:email)
            ORDER BY CASE WHEN p.status = 'ACTIVE' THEN 0 WHEN p.status = 'COMPLETED' THEN 1 ELSE 2 END,
                     p.activatedAt DESC
            """)
    List<ProgressPackageCopy> findByLearnerEmail(@Param("email") String email);

    @Query("""
            SELECT p FROM ProgressPackageCopy p
            WHERE p.parentEmail IS NOT NULL
              AND lower(p.parentEmail) = lower(:email)
            ORDER BY CASE WHEN p.status = 'ACTIVE' THEN 0 WHEN p.status = 'COMPLETED' THEN 1 ELSE 2 END,
                     p.activatedAt DESC
            """)
    List<ProgressPackageCopy> findByParentEmail(@Param("email") String email);
}
