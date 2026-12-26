package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.entity.DocumentType;

import java.time.Instant;
import java.util.UUID;

/**
 * Never exposes the private storage file_path; always returns a short-lived signed download link.
 */
public record DocumentResponse(
        UUID id,
        UUID learnerId,
        String learnerName,
        DocumentType docType,
        String idLastFour,
        String fileName,
        String mimeType,
        String downloadUrl,
        Instant downloadUrlExpiresAt,
        DocumentStatus status,
        String rejectReason,
        String verifiedByEmail,
        Instant verifiedAt,
        Instant createdAt
) {
}
