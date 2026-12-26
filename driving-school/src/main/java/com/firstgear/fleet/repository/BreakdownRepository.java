package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.Breakdown;
import com.firstgear.fleet.entity.BreakdownStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
public interface BreakdownRepository extends JpaRepository<Breakdown, UUID> {
    List<Breakdown> findTop20ByReportedByEmailIgnoreCaseOrderByReportedAtDesc(String email);

    @Query(value = "SELECT nextval('fleet.breakdown_no_seq')", nativeQuery = true)
    long nextBreakdownSequence();

    Optional<Breakdown> findFirstByVehicleIdAndStatusNot(UUID vehicleId, BreakdownStatus status);

    boolean existsByVehicleIdAndStatusNot(UUID vehicleId, BreakdownStatus status);

    @Query("""
        SELECT DISTINCT b.vehicleId FROM Breakdown b
        WHERE b.vehicleId IN :vehicleIds
          AND b.status <> :resolvedStatus
        """)
    Set<UUID> findVehicleIdsWithUnresolvedBreakdown(
        @Param("vehicleIds") Collection<UUID> vehicleIds,
        @Param("resolvedStatus") BreakdownStatus resolvedStatus
    );

    long countByStatusNot(BreakdownStatus status);

    @Query("""
        SELECT b FROM Breakdown b
        WHERE (:vehicleId IS NULL OR b.vehicleId = :vehicleId)
          AND (:status IS NULL OR b.status = :status)
        ORDER BY b.reportedAt DESC
        """)
    Page<Breakdown> findFiltered(
        @Param("vehicleId") UUID vehicleId,
        @Param("status") BreakdownStatus status,
        Pageable pageable
    );

    List<Breakdown> findByStatusNotAndBlockedUntilBefore(BreakdownStatus status, Instant blockedUntilThreshold);
}
