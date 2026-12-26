package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.VehicleBlock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VehicleBlockRepository extends JpaRepository<VehicleBlock, UUID> {

    Optional<VehicleBlock> findByVehicleIdAndSourceRef(UUID vehicleId, String sourceRef);

    @Query("""
            SELECT b FROM VehicleBlock b
            WHERE b.removedAt IS NULL
              AND b.vehicleId IN :vehicleIds
              AND b.fromAt < :toAt
              AND (b.untilAt IS NULL OR b.untilAt > :fromAt)
            ORDER BY b.fromAt
            """)
    List<VehicleBlock> findActiveOverlapping(
            @Param("vehicleIds") List<UUID> vehicleIds,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Query("""
            SELECT b FROM VehicleBlock b
            WHERE b.removedAt IS NULL
              AND b.fromAt < :toAt
              AND (b.untilAt IS NULL OR b.untilAt > :fromAt)
            ORDER BY b.fromAt
            """)
    List<VehicleBlock> findAllActiveOverlapping(
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );

    @Query("""
            SELECT COUNT(b) > 0 FROM VehicleBlock b
            WHERE b.removedAt IS NULL
              AND b.vehicleId = :vehicleId
              AND b.fromAt < :toAt
              AND (b.untilAt IS NULL OR b.untilAt > :fromAt)
            """)
    boolean existsActiveOverlap(
            @Param("vehicleId") UUID vehicleId,
            @Param("fromAt") Instant fromAt,
            @Param("toAt") Instant toAt
    );
}
