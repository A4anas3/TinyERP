package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.FinePaymentStatus;
import com.firstgear.fleet.entity.FineTraceStatus;
import com.firstgear.fleet.entity.TrafficFine;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Repository
public interface TrafficFineRepository extends JpaRepository<TrafficFine, UUID> {

    boolean existsByChallanNoIgnoreCase(String challanNo);

    boolean existsByChallanNoIgnoreCaseAndIdNot(String challanNo, UUID id);

    @Query("""
        SELECT f FROM TrafficFine f
        WHERE f.vehicleId = :vehicleId
          AND f.traceStatus = 'NOT_FOUND'
          AND f.offenceAt >= :fromAt
          AND f.offenceAt <= :toAt
        """)
    List<TrafficFine> findUnmatchedForVehicleInWindow(
        @Param("vehicleId") UUID vehicleId,
        @Param("fromAt") Instant fromAt,
        @Param("toAt") Instant toAt
    );

    long countByPaymentStatus(FinePaymentStatus paymentStatus);

    @Query("""
        SELECT f FROM TrafficFine f
        WHERE (:vehicleId IS NULL OR f.vehicleId = :vehicleId)
          AND (:traceStatus IS NULL OR f.traceStatus = :traceStatus)
          AND (:paymentStatus IS NULL OR f.paymentStatus = :paymentStatus)
        ORDER BY f.offenceAt DESC
        """)
    Page<TrafficFine> findFiltered(
        @Param("vehicleId") UUID vehicleId,
        @Param("traceStatus") FineTraceStatus traceStatus,
        @Param("paymentStatus") FinePaymentStatus paymentStatus,
        Pageable pageable
    );
}
