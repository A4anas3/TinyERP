package com.firstgear.learner.repository;

import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface RtoTestRepository extends JpaRepository<RtoTest, UUID> {

    List<RtoTest> findByLearnerIdOrderBySlotAtDesc(UUID learnerId);

    List<RtoTest> findByLicenceCaseIdOrderBySlotAtDesc(UUID licenceCaseId);

    List<RtoTest> findByLicenceCaseIdAndStatus(UUID licenceCaseId, RtoTestStatus status);

    List<RtoTest> findByLearnerIdInAndStatusOrderBySlotAtAsc(Collection<UUID> learnerIds, RtoTestStatus status);

    int countByLicenceCaseIdAndTestTypeAndStatusNotIn(UUID licenceCaseId,
                                                      RtoTestType testType,
                                                      Collection<RtoTestStatus> statuses);

    boolean existsByLicenceCaseIdAndTestTypeAndStatus(UUID licenceCaseId, RtoTestType testType, RtoTestStatus status);

    @Query("""
            SELECT t FROM RtoTest t
            WHERE (:q = ''
                   OR LOCATE(LOWER(:q), LOWER(t.learnerName)) > 0
                   OR LOCATE(:q, t.learnerPhone) > 0
                   OR LOCATE(LOWER(:q), LOWER(t.rtoOffice)) > 0
                   OR LOCATE(LOWER(:q), LOWER(t.vehicleCode)) > 0
                   OR LOCATE(LOWER(:q), LOWER(t.bookingRef)) > 0)
              AND (:status IS NULL OR t.status = :status)
              AND (:testType IS NULL OR t.testType = :testType)
              AND (:filterByCase = false OR t.licenceCaseId = :licenceCaseId)
              AND (:filterByFrom = false OR t.slotAt >= :fromAt)
              AND (:filterByTo = false OR t.slotAt < :toAt)
            ORDER BY CASE WHEN t.status = com.firstgear.learner.entity.RtoTestStatus.BOOKED THEN 0 ELSE 1 END
            """)
    Page<RtoTest> search(@Param("q") String q,
                         @Param("status") RtoTestStatus status,
                         @Param("testType") RtoTestType testType,
                         @Param("filterByCase") boolean filterByCase,
                         @Param("licenceCaseId") UUID licenceCaseId,
                         @Param("filterByFrom") boolean filterByFrom,
                         @Param("fromAt") Instant fromAt,
                         @Param("filterByTo") boolean filterByTo,
                         @Param("toAt") Instant toAt,
                         Pageable pageable);

    @Query("""
            SELECT t FROM RtoTest t
            WHERE t.status = com.firstgear.learner.entity.RtoTestStatus.BOOKED
              AND t.slotAt >= :fromAt
              AND t.slotAt < :toAt
            ORDER BY t.slotAt ASC
            """)
    List<RtoTest> findBookedBetween(@Param("fromAt") Instant fromAt,
                                  @Param("toAt") Instant toAt,
                                  Pageable pageable);

    @Query("""
            SELECT t FROM RtoTest t
            WHERE t.status = com.firstgear.learner.entity.RtoTestStatus.BOOKED
              AND t.testType = com.firstgear.learner.entity.RtoTestType.DRIVING
              AND t.vehicleId IS NULL
            ORDER BY t.slotAt ASC
            """)
    List<RtoTest> findDrivingTestsWithoutCar(Pageable pageable);
}
