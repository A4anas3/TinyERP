package com.firstgear.finance.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.finance.dto.request.CreateReportShareRequest;
import com.firstgear.finance.dto.response.ReportShareCreatedResponse;
import com.firstgear.finance.dto.response.ReportShareSummaryResponse;
import com.firstgear.finance.dto.response.SharedReportResponse;
import com.firstgear.finance.entity.ReportShare;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.repository.ReportShareRepository;
import com.firstgear.shared.dto.response.PageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

/**
 * Manages read-only, expiring, revocable share links for aggregate finance reports.
 * NEVER stores the plaintext token (only SHA-256 hash) and NEVER includes personal data.
 */
@Service
@RequiredArgsConstructor
public class ReportShareService {

    private static final int DEFAULT_DAYS_VALID = 7;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final ReportShareRepository reportShareRepository;
    private final ReportService reportService;
    private final FinanceAccessService accessService;
    private final ObjectMapper objectMapper;

    @Transactional
    public ReportShareCreatedResponse createShare(CreateReportShareRequest request) {
        accessService.requireOwner();

        int daysValid = request.daysValid() != null ? request.daysValid() : DEFAULT_DAYS_VALID;
        Map<String, Object> snapshot = reportService.buildShareableSnapshot(
                request.reportType(),
                request.periodFrom(),
                request.periodTo()
        );

        String json;
        try {
            json = objectMapper.writeValueAsString(snapshot);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize report snapshot", ex);
        }

        String rawToken = generateToken();
        String tokenHash = sha256Hex(rawToken);
        OffsetDateTime expiresAt = OffsetDateTime.now(ZoneOffset.UTC).plusDays(daysValid);
        String title = (request.title() == null || request.title().isBlank())
                ? request.reportType().name() + " (" + request.periodFrom() + " to " + request.periodTo() + ")"
                : request.title().trim();

        ReportShare share = ReportShare.builder()
                .title(title)
                .reportType(request.reportType().name())
                .periodFrom(request.periodFrom())
                .periodTo(request.periodTo())
                .tokenHash(tokenHash)
                .reportData(json)
                .expiresAt(expiresAt)
                .viewCount(0)
                .build();
        share.setCreatedByEmail(accessService.emailLower());
        share = reportShareRepository.saveAndFlush(share);

        return new ReportShareCreatedResponse(
                share.getId(),
                share.getTitle(),
                share.getReportType(),
                share.getPeriodFrom(),
                share.getPeriodTo(),
                rawToken,
                "/api/v1/shared-reports/" + rawToken,
                share.getExpiresAt()
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportShareSummaryResponse> listShares(Pageable pageable) {
        accessService.requireOwner();
        Page<ReportShareSummaryResponse> page = reportShareRepository.findAllSummaries(pageable);
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Transactional
    public void revokeShare(UUID id) {
        accessService.requireOwner();
        ReportShare share = reportShareRepository.findById(id)
                .orElseThrow(() -> new FinanceNotFoundException("Report share not found: " + id));
        if (share.getRevokedAt() == null) {
            share.setRevokedAt(OffsetDateTime.now(ZoneOffset.UTC));
            reportShareRepository.save(share);
        }
    }

    /**
     * Public read-only access by token. Returns 404 when unknown, expired, or revoked
     * so valid vs invalid links cannot be enumerated.
     */
    @Transactional
    public SharedReportResponse viewSharedReport(String rawToken) {
        String tokenHash = sha256Hex(rawToken);
        ReportShare share = reportShareRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new FinanceNotFoundException("Shared report not found or no longer available"));

        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (share.getRevokedAt() != null || share.getExpiresAt().isBefore(now)) {
            throw new FinanceNotFoundException("Shared report has expired or been revoked");
        }

        reportShareRepository.incrementViewCount(share.getId());
        Map<String, Object> data;
        try {
            data = objectMapper.readValue(share.getReportData(), new TypeReference<>() {});
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to deserialize shared report snapshot", ex);
        }

        return new SharedReportResponse(
                share.getTitle(),
                share.getReportType(),
                share.getPeriodFrom(),
                share.getPeriodTo(),
                data,
                share.getExpiresAt(),
                share.getViewCount() + 1
        );
    }

    private String generateToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 not available", ex);
        }
    }
}
