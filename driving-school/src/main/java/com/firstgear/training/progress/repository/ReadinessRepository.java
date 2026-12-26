package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Readiness;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReadinessRepository extends JpaRepository<Readiness, UUID>, JpaSpecificationExecutor<Readiness> {

    Optional<Readiness> findByLearnerIdAndVehicleType(UUID learnerId, ProgressVehicleType vehicleType);

    List<Readiness> findByLearnerId(UUID learnerId);
}
