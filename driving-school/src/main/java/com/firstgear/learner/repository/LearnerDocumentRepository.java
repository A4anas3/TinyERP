package com.firstgear.learner.repository;

import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.LearnerDocument;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface LearnerDocumentRepository extends JpaRepository<LearnerDocument, UUID> {
    List<LearnerDocument> findByLearnerIdOrderByCreatedAtDesc(UUID learnerId);
    boolean existsByLearnerIdAndDocTypeAndStatus(UUID learnerId, DocumentType docType, DocumentStatus status);
    boolean existsByLearnerIdAndDocTypeAndStatusIn(UUID learnerId, DocumentType docType, List<DocumentStatus> statuses);
    boolean existsByFilePath(String filePath);
    long countByStatus(DocumentStatus status);
    List<LearnerDocument> findByStatusOrderByCreatedAtAsc(DocumentStatus status, Pageable pageable);
}
