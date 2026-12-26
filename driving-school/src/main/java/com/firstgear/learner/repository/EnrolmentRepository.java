package com.firstgear.learner.repository;

import com.firstgear.learner.entity.Enrolment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EnrolmentRepository extends JpaRepository<Enrolment, UUID> {
    Optional<Enrolment> findByFormTokenHash(String formTokenHash);
    List<Enrolment> findByLearnerIdOrderByCreatedAtDesc(UUID learnerId);
}
