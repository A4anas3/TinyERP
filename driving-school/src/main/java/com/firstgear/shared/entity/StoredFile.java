package com.firstgear.shared.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Tracks every issued upload link and internal file so attachments can be claimed once
 * by the uploader (or staff) and never swapped or stolen by path guessing (L11, S13).
 */
@Entity
@Table(schema = "common", name = "stored_file")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StoredFile extends BaseEntity {

    @Column(name = "file_path", nullable = false, unique = true)
    private String filePath;

    @Column(name = "category", nullable = false)
    private String category;

    @Column(name = "file_name", nullable = false)
    private String fileName;

    @Column(name = "mime_type", nullable = false)
    private String mimeType;

    @Column(name = "expected_size_bytes", nullable = false)
    private Long expectedSizeBytes;

    @Column(name = "actual_size_bytes")
    private Long actualSizeBytes;

    @Column(name = "uploaded_by_email")
    private String uploadedByEmail;

    @Column(name = "uploaded_at")
    private Instant uploadedAt;

    @Column(name = "used_by")
    private String usedBy;

    @Column(name = "used_at")
    private Instant usedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    @Builder.Default
    private StoredFileStatus status = StoredFileStatus.PENDING_UPLOAD;
}
