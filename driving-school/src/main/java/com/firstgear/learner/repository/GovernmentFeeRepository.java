package com.firstgear.learner.repository;

import com.firstgear.learner.entity.GovernmentFee;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GovernmentFeeRepository extends JpaRepository<GovernmentFee, UUID> {

    Optional<GovernmentFee> findByRequestKey(String requestKey);

    List<GovernmentFee> findByLicenceCaseIdOrderByCreatedAtDesc(UUID licenceCaseId);
}
