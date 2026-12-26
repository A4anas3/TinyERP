package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookableVehicleRepository extends JpaRepository<BookableVehicle, UUID> {

    Optional<BookableVehicle> findByVehicleId(UUID vehicleId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM BookableVehicle v WHERE v.vehicleId = :vehicleId")
    Optional<BookableVehicle> findByVehicleIdForUpdate(@Param("vehicleId") UUID vehicleId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM BookableVehicle v WHERE v.vehicleType = :vehicleType AND v.bookable = true ORDER BY v.vehicleId")
    List<BookableVehicle> findBookableByTypeForUpdate(@Param("vehicleType") TrainingVehicleType vehicleType);

    List<BookableVehicle> findByVehicleTypeAndBookableTrueOrderByCodeAsc(TrainingVehicleType vehicleType);

    List<BookableVehicle> findAllByOrderByCodeAsc();

    List<BookableVehicle> findByVehicleTypeOrderByCodeAsc(TrainingVehicleType vehicleType);
}
