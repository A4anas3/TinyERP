package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.VehicleMonthlyCost;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Repository
public interface VehicleMonthlyCostRepository extends JpaRepository<VehicleMonthlyCost, UUID> {

    List<VehicleMonthlyCost> findByMonthOrderByVehicleCodeAsc(LocalDate month);

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query(value = """
        INSERT INTO fleet.vehicle_monthly_cost (
            vehicle_id, vehicle_code, vehicle_type, month,
            fuel_cost, service_cost, paper_cost, fine_cost, total_cost,
            km_run, lessons_count, breakdown_count, downtime_minutes, created_by_email
        )
        VALUES (
            :vehicleId, :vehicleCode, :vehicleType, :month,
            :fuelDelta, :serviceDelta, :paperDelta, :fineDelta, :totalDelta,
            :kmDelta, :lessonsDelta, :breakdownDelta, :downtimeDelta, :actorEmail
        )
        ON CONFLICT (vehicle_id, month) DO UPDATE SET
            vehicle_code     = EXCLUDED.vehicle_code,
            vehicle_type     = EXCLUDED.vehicle_type,
            fuel_cost        = fleet.vehicle_monthly_cost.fuel_cost + EXCLUDED.fuel_cost,
            service_cost     = fleet.vehicle_monthly_cost.service_cost + EXCLUDED.service_cost,
            paper_cost       = fleet.vehicle_monthly_cost.paper_cost + EXCLUDED.paper_cost,
            fine_cost        = fleet.vehicle_monthly_cost.fine_cost + EXCLUDED.fine_cost,
            total_cost       = fleet.vehicle_monthly_cost.total_cost + EXCLUDED.total_cost,
            km_run           = GREATEST(0, fleet.vehicle_monthly_cost.km_run + EXCLUDED.km_run),
            lessons_count    = GREATEST(0, fleet.vehicle_monthly_cost.lessons_count + EXCLUDED.lessons_count),
            breakdown_count  = GREATEST(0, fleet.vehicle_monthly_cost.breakdown_count + EXCLUDED.breakdown_count),
            downtime_minutes = GREATEST(0, fleet.vehicle_monthly_cost.downtime_minutes + EXCLUDED.downtime_minutes),
            updated_at       = now(),
            version          = fleet.vehicle_monthly_cost.version + 1
        """, nativeQuery = true)
    void addAtomicDelta(
        @Param("vehicleId") UUID vehicleId,
        @Param("vehicleCode") String vehicleCode,
        @Param("vehicleType") String vehicleType,
        @Param("month") LocalDate month,
        @Param("fuelDelta") BigDecimal fuelDelta,
        @Param("serviceDelta") BigDecimal serviceDelta,
        @Param("paperDelta") BigDecimal paperDelta,
        @Param("fineDelta") BigDecimal fineDelta,
        @Param("totalDelta") BigDecimal totalDelta,
        @Param("kmDelta") int kmDelta,
        @Param("lessonsDelta") int lessonsDelta,
        @Param("breakdownDelta") int breakdownDelta,
        @Param("downtimeDelta") int downtimeDelta,
        @Param("actorEmail") String actorEmail
    );
}
