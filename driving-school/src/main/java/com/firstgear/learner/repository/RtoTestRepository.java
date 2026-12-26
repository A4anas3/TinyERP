package com.firstgear.learner.repository;

import com.firstgear.learner.entity.RtoTest;
import com.firstgear.learner.entity.RtoTestType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface RtoTestRepository extends JpaRepository<RtoTest, UUID> {
    List<RtoTest> findByLearnerIdOrderBySlotAtDesc(UUID learnerId);
    List<RtoTest> findByLicenceCaseIdOrderBySlotAtDesc(UUID licenceCaseId);
    int countByLicenceCaseIdAndTestType(UUID licenceCaseId, RtoTestType testType);
}
