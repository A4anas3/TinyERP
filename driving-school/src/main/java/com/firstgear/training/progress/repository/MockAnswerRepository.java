package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.MockAnswer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MockAnswerRepository extends JpaRepository<MockAnswer, UUID> {

    List<MockAnswer> findByMockTestIdOrderByQuestionNoAsc(UUID mockTestId);
}
