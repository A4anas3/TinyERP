package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.MockTest;
import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MockTestRepository extends JpaRepository<MockTest, UUID>, JpaSpecificationExecutor<MockTest> {

    Optional<MockTest> findByLearnerIdAndVehicleTypeAndStatus(
            UUID learnerId, ProgressVehicleType vehicleType, MockTestStatus status);

    List<MockTest> findByLearnerIdAndVehicleTypeAndStatusOrderBySubmittedAtDesc(
            UUID learnerId, ProgressVehicleType vehicleType, MockTestStatus status, Pageable pageable);

    List<MockTest> findByStatusAndExpiresAtBefore(MockTestStatus status, Instant cutoff);

    long countByLearnerIdAndVehicleTypeAndStatus(
            UUID learnerId, ProgressVehicleType vehicleType, MockTestStatus status);
}
