package com.firstgear.learner.repository;

import com.firstgear.learner.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ReviewRepository extends JpaRepository<Review, UUID> {
    List<Review> findByLearnerIdOrderByRequestedAtDesc(UUID learnerId);
}
