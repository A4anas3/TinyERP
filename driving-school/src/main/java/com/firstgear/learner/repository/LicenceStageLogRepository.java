package com.firstgear.learner.repository;

import com.firstgear.learner.entity.LicenceStageLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface LicenceStageLogRepository extends JpaRepository<LicenceStageLog, UUID> {
    List<LicenceStageLog> findByLearnerIdOrderByCreatedAtDesc(UUID learnerId);
    List<LicenceStageLog> findByLicenceCaseIdOrderByCreatedAtDesc(UUID licenceCaseId);
}
