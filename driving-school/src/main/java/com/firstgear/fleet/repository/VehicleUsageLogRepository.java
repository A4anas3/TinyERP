package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.UsagePurpose;
import com.firstgear.fleet.entity.VehicleUsageLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VehicleUsageLogRepository extends JpaRepository<VehicleUsageLog, UUID> {

    Optional<VehicleUsageLog> findByLessonId(UUID lessonId);

    boolean existsByLessonId(UUID lessonId);

    @Query("""
        SELECT u FROM VehicleUsageLog u
        WHERE u.vehicleId = :vehicleId
          AND (:purpose IS NULL OR u.purpose = :purpose)
          AND u.fromAt >= COALESCE(:fromAt, u.fromAt)
          AND u.fromAt <= COALESCE(:toAt, u.fromAt)
        ORDER BY u.fromAt DESC
        """)
    Page<VehicleUsageLog> findFiltered(
        @Param("vehicleId") UUID vehicleId,
        @Param("purpose") UsagePurpose purpose,
        @Param("fromAt") Instant fromAt,
        @Param("toAt") Instant toAt,
        Pageable pageable
    );

    /**
     * Strict match: offenceAt falls between fromAt (inclusive) and toAt (inclusive).
     * An open trip (toAt IS NULL) is treated as running "until now" (F14).
     */
    @Query("""
        SELECT u FROM VehicleUsageLog u
        WHERE u.vehicleId = :vehicleId
          AND u.fromAt <= :offenceAt
          AND (
              (u.toAt IS NOT NULL AND u.toAt >= :offenceAt)
              OR (u.toAt IS NULL AND :offenceAt <= :now)
          )
        ORDER BY u.fromAt DESC
        """)
    List<VehicleUsageLog> findMatchingByTimeWindow(
        @Param("vehicleId") UUID vehicleId,
        @Param("offenceAt") Instant offenceAt,
        @Param("now") Instant now
    );

    @Query("""
        SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END
        FROM VehicleUsageLog u
        WHERE u.vehicleId = :vehicleId
          AND u.lessonId IS NULL
          AND u.fromAt < :endBound
          AND (u.toAt IS NULL OR u.toAt > :startBound)
        """)
    boolean existsOverlappingManualTrip(
        @Param("vehicleId") UUID vehicleId,
        @Param("startBound") Instant startBound,
        @Param("endBound") Instant endBound
    );

    @Query("""
        SELECT u FROM VehicleUsageLog u
        WHERE u.vehicleId = :vehicleId
          AND u.fromAt < :offenceAt
        ORDER BY COALESCE(u.toAt, u.fromAt) DESC, u.fromAt DESC
        """)
    List<VehicleUsageLog> findTripsBefore(
        @Param("vehicleId") UUID vehicleId,
        @Param("offenceAt") Instant offenceAt,
        Pageable pageable
    );

    @Query("""
        SELECT u FROM VehicleUsageLog u
        WHERE u.vehicleId = :vehicleId
          AND u.fromAt > :offenceAt
        ORDER BY u.fromAt ASC
        """)
    List<VehicleUsageLog> findTripsAfter(
        @Param("vehicleId") UUID vehicleId,
        @Param("offenceAt") Instant offenceAt,
        Pageable pageable
    );

    @Query("""
        SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END
        FROM VehicleUsageLog u
        WHERE u.vehicleId = :vehicleId
          AND u.purpose IN ('LESSON', 'TEST_DAY')
          AND (u.toAt IS NULL OR u.fromAt > :now)
        """)
    boolean existsOpenOrFutureLessonUsage(
        @Param("vehicleId") UUID vehicleId,
        @Param("now") Instant now
    );
}
