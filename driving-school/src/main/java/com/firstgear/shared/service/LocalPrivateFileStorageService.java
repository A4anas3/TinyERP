package com.firstgear.shared.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.config.StorageProperties;
import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.util.TokenHashUtil;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Private filesystem-backed implementation of FileStorageService using short-lived HMAC-signed URLs.
 * Can be replaced with S3 / GCS / Supabase Storage without touching module code.
 * Never logs file links or signed tokens.
 */
@Service
public class LocalPrivateFileStorageService implements FileStorageService {

    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "image/jpeg",
            "image/png",
            "application/pdf"
    );

    private final Path rootDir;
    private final byte[] signingKey;
    private final long uploadTtlSeconds;
    private final long downloadTtlSeconds;
    private final long maxFileSizeBytes;
    private final ObjectMapper objectMapper;

    public LocalPrivateFileStorageService(StorageProperties props, ObjectMapper objectMapper) {
        this.rootDir = Paths.get(props.rootDir()).toAbsolutePath().normalize();
        String secret = props.signingSecret() == null ? "dev-insecure-default-change-me-32-chars" : props.signingSecret();
        this.signingKey = secret.getBytes(StandardCharsets.UTF_8);
        this.uploadTtlSeconds = props.uploadUrlTtlSeconds();
        this.downloadTtlSeconds = props.downloadUrlTtlSeconds();
        this.maxFileSizeBytes = props.maxFileSizeBytes();
        this.objectMapper = objectMapper;
    }

    @Override
    public void claimUpload(String filePath, String category, String usedBy) {
        if (filePath == null || filePath.isBlank()) {
            throw new BadRequestException("INVALID_FILE_PATH", "File path is required.");
        }
        Path target = resolveSafe(filePath);
        if (!Files.exists(target)) {
            throw new ResourceNotFoundException("FILE_NOT_FOUND", "Uploaded file was not found.");
        }
    }

    @Override
    public void validateFileMetadata(String mimeType, long sizeBytes) {
        if (mimeType == null || !ALLOWED_MIME_TYPES.contains(mimeType.trim().toLowerCase(Locale.ROOT))) {
            throw new BadRequestException("INVALID_FILE_TYPE", "Only JPG, PNG, and PDF files are allowed.");
        }
        if (sizeBytes <= 0 || sizeBytes > maxFileSizeBytes) {
            throw new BadRequestException("INVALID_FILE_SIZE", "File size must be between 1 byte and 10 MB.");
        }
    }

    @Override
    public SignedUrlResponse createUploadUrl(String category, String fileName, String mimeType, long sizeBytes) {
        validateFileMetadata(mimeType, sizeBytes);
        String safeCategory = sanitizeSegment(category);
        String extension = extensionForMime(mimeType);
        String filePath = safeCategory + "/" + UUID.randomUUID() + extension;
        Instant expiresAt = Instant.now().plusSeconds(uploadTtlSeconds);
        TokenPayload payload = new TokenPayload("PUT", filePath, mimeType.trim().toLowerCase(Locale.ROOT),
                sanitizeFileName(fileName), expiresAt.getEpochSecond());
        String token = signPayload(payload);
        return new SignedUrlResponse("/api/v1/files/content/" + token, filePath, expiresAt, "PUT");
    }

    @Override
    public SignedUrlResponse createDownloadUrl(String filePath) {
        if (filePath == null || filePath.isBlank()) {
            throw new BadRequestException("INVALID_FILE_PATH", "File path is required.");
        }
        String normalized = normalizeRelativePath(filePath);
        Instant expiresAt = Instant.now().plusSeconds(downloadTtlSeconds);
        String mimeType = guessMime(normalized);
        String fileName = Paths.get(normalized).getFileName().toString();
        TokenPayload payload = new TokenPayload("GET", normalized, mimeType, fileName, expiresAt.getEpochSecond());
        String token = signPayload(payload);
        return new SignedUrlResponse("/api/v1/files/content/" + token, normalized, expiresAt, "GET");
    }

    @Override
    public String saveInternalBytes(String category, String fileName, String mimeType, byte[] content) {
        validateFileMetadata(mimeType, content == null ? 0 : content.length);
        String safeCategory = sanitizeSegment(category);
        String extension = extensionForMime(mimeType);
        String filePath = safeCategory + "/" + UUID.randomUUID() + extension;
        writeToDisk(filePath, content);
        return filePath;
    }

    @Override
    public void storeByToken(String token, String contentType, byte[] content) {
        TokenPayload payload = verifyToken(token, "PUT");
        long size = content == null ? 0 : content.length;
        String effectiveMime = (contentType == null || contentType.isBlank()) ? payload.mimeType() : contentType;
        validateFileMetadata(effectiveMime, size);
        writeToDisk(payload.filePath(), content);
    }

    @Override
    public StoredFileContent loadByToken(String token) {
        TokenPayload payload = verifyToken(token, "GET");
        Path target = resolveSafe(payload.filePath());
        if (!Files.exists(target)) {
            throw new ResourceNotFoundException("FILE_NOT_FOUND", "Stored file was not found.");
        }
        try {
            return new StoredFileContent(payload.filePath(), payload.mimeType(), payload.fileName(), Files.readAllBytes(target));
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read stored file", ex);
        }
    }

    private void writeToDisk(String relativePath, byte[] content) {
        Path target = resolveSafe(relativePath);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to write file to private storage", ex);
        }
    }

    private Path resolveSafe(String relativePath) {
        String normalized = normalizeRelativePath(relativePath);
        Path target = rootDir.resolve(normalized).normalize();
        if (!target.startsWith(rootDir)) {
            throw new ForbiddenException("INVALID_FILE_PATH", "Path traversal is not allowed.");
        }
        return target;
    }

    private String normalizeRelativePath(String raw) {
        String cleaned = raw.trim().replace('\\', '/');
        while (cleaned.startsWith("/")) {
            cleaned = cleaned.substring(1);
        }
        if (cleaned.contains("..")) {
            throw new ForbiddenException("INVALID_FILE_PATH", "Invalid file path.");
        }
        return cleaned;
    }

    private String signPayload(TokenPayload payload) {
        try {
            byte[] json = objectMapper.writeValueAsBytes(payload);
            String encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(json);
            String sig = hmacSha256(encoded);
            return encoded + "." + sig;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to sign storage token", ex);
        }
    }

    private TokenPayload verifyToken(String token, String expectedMethod) {
        if (token == null || !token.contains(".")) {
            throw new ForbiddenException("INVALID_FILE_TOKEN", "Signed file link is invalid.");
        }
        String[] parts = token.split("\\.", 2);
        String expectedSig = hmacSha256(parts[0]);
        if (!TokenHashUtil.constantTimeEquals(expectedSig, parts[1])) {
            throw new ForbiddenException("INVALID_FILE_TOKEN", "Signed file link signature is invalid.");
        }
        try {
            byte[] json = Base64.getUrlDecoder().decode(parts[0]);
            TokenPayload payload = objectMapper.readValue(json, TokenPayload.class);
            if (!expectedMethod.equals(payload.method())) {
                throw new ForbiddenException("INVALID_FILE_TOKEN", "Signed file link cannot be used for this operation.");
            }
            if (Instant.now().getEpochSecond() > payload.expiresAtEpoch()) {
                throw new ForbiddenException("FILE_TOKEN_EXPIRED", "Signed file link has expired.");
            }
            return payload;
        } catch (ForbiddenException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ForbiddenException("INVALID_FILE_TOKEN", "Signed file link could not be parsed.");
        }
    }

    private String hmacSha256(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingKey, "HmacSHA256"));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to compute HMAC", ex);
        }
    }

    private String sanitizeSegment(String segment) {
        String cleaned = segment.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_-]", "");
        return cleaned.isEmpty() ? "general" : cleaned;
    }

    private String sanitizeFileName(String fileName) {
        String name = Paths.get(fileName).getFileName().toString();
        return name.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private String extensionForMime(String mimeType) {
        return switch (mimeType.trim().toLowerCase(Locale.ROOT)) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "application/pdf" -> ".pdf";
            default -> throw new BadRequestException("INVALID_FILE_TYPE", "Only JPG, PNG, and PDF files are allowed.");
        };
    }

    private String guessMime(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".pdf")) return "application/pdf";
        return "application/octet-stream";
    }

    private record TokenPayload(String method, String filePath, String mimeType, String fileName, long expiresAtEpoch) {
    }
}
