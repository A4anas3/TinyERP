package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.FuelLog;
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
public interface FuelLogRepository extends JpaRepository<FuelLog, UUID> {

    @Query("""
        SELECT f FROM FuelLog f
        WHERE f.vehicleId = :vehicleId
          AND f.filledAt >= COALESCE(:fromAt, f.filledAt)
          AND f.filledAt <= COALESCE(:toAt, f.filledAt)
        ORDER BY f.filledAt DESC
        """)
    Page<FuelLog> findFiltered(
        @Param("vehicleId") UUID vehicleId,
        @Param("fromAt") Instant fromAt,
        @Param("toAt") Instant toAt,
        Pageable pageable
    );

    Optional<FuelLog> findByIdAndVehicleId(UUID id, UUID vehicleId);

    /**
     * True when this fill happened no later than another one with an equal or higher reading: a late receipt, not an
     * odometer going backwards.
     */
    boolean existsByVehicleIdAndFilledAtGreaterThanEqualAndOdometerKmGreaterThanEqual(
        UUID vehicleId,
        Instant filledAt,
        Integer odometerKm
    );

    Optional<FuelLog> findFirstByVehicleIdAndFilledAtLessThanEqualOrderByFilledAtDescCreatedAtDesc(
        UUID vehicleId,
        Instant filledAt
    );

    Optional<FuelLog> findFirstByVehicleIdAndIdNotAndFilledAtLessThanEqualOrderByFilledAtDescCreatedAtDesc(
        UUID vehicleId,
        UUID excludedId,
        Instant filledAt
    );

    @Query("""
        SELECT f FROM FuelLog f
        WHERE f.vehicleId = :vehicleId
          AND f.id <> :excludedId
          AND (f.filledAt > :filledAt OR (f.filledAt = :filledAt AND f.createdAt > :createdAt))
        ORDER BY f.filledAt ASC, f.createdAt ASC
        """)
    List<FuelLog> findNextAfter(
        @Param("vehicleId") UUID vehicleId,
        @Param("excludedId") UUID excludedId,
        @Param("filledAt") Instant filledAt,
        @Param("createdAt") Instant createdAt,
        Pageable pageable
    );
}
