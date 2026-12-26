package com.firstgear.fleet.repository;

import com.firstgear.fleet.dto.response.VehicleSummaryResponse;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VehicleRepository extends JpaRepository<Vehicle, UUID> {

    /**
     * Row lock for changes that several people can make at the same moment (odometer, breakdown, status).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM Vehicle v WHERE v.id = :id")
    Optional<Vehicle> findByIdForUpdate(@Param("id") UUID id);

    Optional<Vehicle> findByCodeIgnoreCase(String code);

    Optional<Vehicle> findByRegistrationNo(String registrationNo);

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByRegistrationNo(String registrationNo);

    @Query("""
        SELECT new com.firstgear.fleet.dto.response.VehicleSummaryResponse(
            v.id,
            v.code,
            v.registrationNo,
            v.vehicleType,
            v.make,
            v.model,
            v.manufactureYear,
            v.fuelType,
            v.transmission,
            v.dualControl,
            v.odometerKm,
            v.status,
            v.statusNote,
            v.nextPaperExpiryOn,
            v.nextServiceOn,
            v.nextServiceKm,
            v.breakdownCount,
            v.version
        )
        FROM Vehicle v
        WHERE (:vehicleType IS NULL OR v.vehicleType = :vehicleType)
          AND (:status IS NULL OR v.status = :status)
          AND (:dualControl IS NULL OR v.dualControl = :dualControl)
          AND (
              :search IS NULL
              OR LOWER(v.code) LIKE LOWER(CONCAT('%', :search, '%'))
              OR LOWER(v.registrationNo) LIKE LOWER(CONCAT('%', :search, '%'))
              OR LOWER(COALESCE(v.make, '')) LIKE LOWER(CONCAT('%', :search, '%'))
              OR LOWER(COALESCE(v.model, '')) LIKE LOWER(CONCAT('%', :search, '%'))
          )
        """)
    Page<VehicleSummaryResponse> findSummaries(
        @Param("vehicleType") VehicleType vehicleType,
        @Param("status") VehicleStatus status,
        @Param("dualControl") Boolean dualControl,
        @Param("search") String search,
        Pageable pageable
    );

    long countByVehicleType(VehicleType vehicleType);

    long countByStatus(VehicleStatus status);

    long countByStatusAndInsuranceExpiresOnBefore(VehicleStatus status, LocalDate today);

    @Query("""
        SELECT v FROM Vehicle v
        WHERE v.status <> :retiredStatus
          AND (
              (v.nextServiceOn IS NOT NULL AND v.nextServiceOn <= :dateThreshold)
              OR (v.nextServiceKm IS NOT NULL AND (v.nextServiceKm - v.odometerKm) <= :kmThreshold)
          )
        ORDER BY v.nextServiceOn ASC NULLS LAST
        """)
    List<Vehicle> findVehiclesDueForService(
        @Param("retiredStatus") VehicleStatus retiredStatus,
        @Param("dateThreshold") LocalDate dateThreshold,
        @Param("kmThreshold") int kmThreshold
    );

    @Query("""
        SELECT v FROM Vehicle v
        WHERE v.status <> :retiredStatus
          AND v.insuranceExpiresOn IS NOT NULL
          AND v.insuranceExpiresOn < :today
        """)
    List<Vehicle> findVehiclesWithExpiredInsurance(
        @Param("retiredStatus") VehicleStatus retiredStatus,
        @Param("today") LocalDate today
    );

    List<Vehicle> findByStatusNot(VehicleStatus status);
}
