package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.ServiceRecord;
import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.ServiceType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ServiceRecordRepository extends JpaRepository<ServiceRecord, UUID> {

    @Query("""
        SELECT s FROM ServiceRecord s
        WHERE s.vehicleId = :vehicleId
          AND (:status IS NULL OR s.status = :status)
          AND (:serviceType IS NULL OR s.serviceType = :serviceType)
        ORDER BY s.plannedFrom DESC
        """)
    Page<ServiceRecord> findFiltered(
        @Param("vehicleId") UUID vehicleId,
        @Param("status") ServiceStatus status,
        @Param("serviceType") ServiceType serviceType,
        Pageable pageable
    );

    @Query("SELECT COALESCE(SUM(s.cost), 0) FROM ServiceRecord s WHERE s.breakdownId = :breakdownId")
    BigDecimal sumCostByBreakdownId(@Param("breakdownId") UUID breakdownId);

    boolean existsByVehicleIdAndStatus(UUID vehicleId, ServiceStatus status);

    Optional<ServiceRecord> findFirstByVehicleIdAndStatusOrderByPlannedFromDesc(UUID vehicleId, ServiceStatus status);
}
