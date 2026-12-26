package com.firstgear.learner.repository;

import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.VehicleType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LicenceCaseRepository extends JpaRepository<LicenceCase, UUID> {

    Optional<LicenceCase> findByLearnerIdAndVehicleType(UUID learnerId, VehicleType vehicleType);

    List<LicenceCase> findByLearnerId(UUID learnerId);

    List<LicenceCase> findByEnrolmentId(UUID enrolmentId);

    @Query("""
            SELECT lc FROM LicenceCase lc
            WHERE (:q = '' OR LOCATE(LOWER(:q), LOWER(lc.learnerName)) > 0)
              AND (:stage IS NULL OR lc.stage = :stage)
              AND (:filterByExpiry = false OR (lc.llExpiresOn IS NOT NULL AND lc.llExpiresOn <= :expiresOnOrBefore
                   AND lc.stage NOT IN (com.firstgear.learner.entity.LicenceStage.PASSED,
                                        com.firstgear.learner.entity.LicenceStage.DL_ISSUED,
                                        com.firstgear.learner.entity.LicenceStage.CLOSED,
                                        com.firstgear.learner.entity.LicenceStage.LL_EXPIRED)))
            """)
    Page<LicenceCase> search(@Param("q") String q,
                             @Param("stage") LicenceStage stage,
                             @Param("filterByExpiry") boolean filterByExpiry,
                             @Param("expiresOnOrBefore") LocalDate expiresOnOrBefore,
                             Pageable pageable);

    @Query("""
            SELECT lc FROM LicenceCase lc
            WHERE lc.llExpiresOn IS NOT NULL
              AND lc.stage NOT IN :excludedStages
            """)
    List<LicenceCase> findActiveWithExpiry(@Param("excludedStages") Collection<LicenceStage> excludedStages);

    @Query("""
            SELECT lc FROM LicenceCase lc
            WHERE lc.dlEligibleOn <= :today
              AND lc.llExpiresOn >= :today
              AND lc.stage = com.firstgear.learner.entity.LicenceStage.LL_ISSUED
            """)
    List<LicenceCase> findEligibleForDlTest(@Param("today") LocalDate today);

    @Query("""
            SELECT lc FROM LicenceCase lc
            WHERE lc.stage = com.firstgear.learner.entity.LicenceStage.DL_TEST_BOOKED
              AND lc.dlTestAt >= :fromAt
              AND lc.dlTestAt < :beforeAt
            """)
    List<LicenceCase> findDrivingTestsBetween(@Param("fromAt") Instant fromAt, @Param("beforeAt") Instant beforeAt);
}
