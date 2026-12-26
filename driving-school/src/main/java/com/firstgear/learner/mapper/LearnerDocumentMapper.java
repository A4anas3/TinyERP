package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.DocumentResponse;
import com.firstgear.learner.entity.LearnerDocument;
import com.firstgear.shared.dto.response.SignedUrlResponse;
import org.springframework.stereotype.Component;

@Component
public class LearnerDocumentMapper {
    public DocumentResponse toResponse(LearnerDocument doc, SignedUrlResponse signedDownload) {
        return new DocumentResponse(
                doc.getId(),
                doc.getLearnerId(),
                doc.getLearnerName(),
                doc.getDocType(),
                doc.getIdLastFour(),
                doc.getFileName(),
                doc.getMimeType(),
                signedDownload != null ? signedDownload.url() : null,
                signedDownload != null ? signedDownload.expiresAt() : null,
                doc.getStatus(),
                doc.getRejectReason(),
                doc.getVerifiedByEmail(),
                doc.getVerifiedAt(),
                doc.getCreatedAt()
        );
    }
}
