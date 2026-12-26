package com.firstgear.shared.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.config.StorageProperties;
import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.entity.StoredFile;
import com.firstgear.shared.entity.StoredFileStatus;
import com.firstgear.shared.exception.AppException;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.repository.StoredFileRepository;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.TokenHashUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Private filesystem-backed implementation of FileStorageService using short-lived HMAC-signed URLs.
 * Can be replaced with S3 / GCS / Supabase Storage without touching module code.
 * Never logs file links or signed tokens.
 */
@Service
public class LocalPrivateFileStorageService implements FileStorageService {

    private static final Logger log = LoggerFactory.getLogger(LocalPrivateFileStorageService.class);

    public static final String KNOWN_DEFAULT_SECRET = "change-this-in-production-min-32-chars-secret-key";
    private static final int MIN_SECRET_LENGTH = 32;
    private static final int STREAM_BUFFER_SIZE = 8192;
    private static final int MAGIC_PEEK_BYTES = 8;

    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "image/jpeg",
            "image/png",
            "application/pdf"
    );

    private static final byte[] PNG_MAGIC = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };
    private static final byte[] JPEG_MAGIC = new byte[]{
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF
    };
    private static final byte[] PDF_MAGIC = new byte[]{
            0x25, 0x50, 0x44, 0x46, 0x2D // %PDF-
    };

    private final Path rootDir;
    private final byte[] signingKey;
    private final long uploadTtlSeconds;
    private final long downloadTtlSeconds;
    private final long maxFileSizeBytes;
    private final ObjectMapper objectMapper;
    private final StoredFileRepository storedFileRepository;
    private final CurrentUserProvider currentUserProvider;

    public LocalPrivateFileStorageService(StorageProperties props,
                                          ObjectMapper objectMapper,
                                          StoredFileRepository storedFileRepository,
                                          CurrentUserProvider currentUserProvider,
                                          Environment environment) {
        this.rootDir = Paths.get(props.rootDir()).toAbsolutePath().normalize();
        this.signingKey = resolveSigningKey(props.signingSecret(), environment);
        this.uploadTtlSeconds = props.uploadUrlTtlSeconds();
        this.downloadTtlSeconds = props.downloadUrlTtlSeconds();
        this.maxFileSizeBytes = props.maxFileSizeBytes();
        this.objectMapper = objectMapper;
        this.storedFileRepository = storedFileRepository;
        this.currentUserProvider = currentUserProvider;
    }

    private static byte[] resolveSigningKey(String configuredSecret, Environment environment) {
        boolean isDevProfile = environment.acceptsProfiles(Profiles.of("dev"));
        String trimmed = configuredSecret == null ? "" : configuredSecret.trim();
        boolean isMissing = trimmed.isEmpty();
        boolean isDefault = KNOWN_DEFAULT_SECRET.equals(trimmed);
        boolean isTooShort = trimmed.length() < MIN_SECRET_LENGTH;

        if (isMissing || isDefault || isTooShort) {
            if (!isDevProfile) {
                throw new IllegalStateException(
                        "app.storage.signing-secret (STORAGE_SIGNING_SECRET) must be configured with a non-default "
                                + "value of at least " + MIN_SECRET_LENGTH + " characters outside the 'dev' profile.");
            }
            if (isMissing) {
                byte[] ephemeral = new byte[32];
                new SecureRandom().nextBytes(ephemeral);
                log.warn("STORAGE_SIGNING_SECRET is not set in 'dev' profile; using an ephemeral random key for this run.");
                return ephemeral;
            }
            log.warn("Using a default or short STORAGE_SIGNING_SECRET because 'dev' profile is active.");
        }
        return trimmed.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    @Transactional
    public void claimUpload(String filePath, String category, String usedBy) {
        if (filePath == null || filePath.isBlank()) {
            throw new BadRequestException("INVALID_FILE_PATH", "File path is required.");
        }
        String normalized = normalizeRelativePath(filePath);
        Path target = resolveSafe(normalized);
        StoredFile record = storedFileRepository.findByFilePathForUpdate(normalized)
                .orElseThrow(() -> new ResourceNotFoundException("FILE_NOT_FOUND", "Uploaded file was not found."));

        String expectedCategory = sanitizeSegment(category);
        if (!expectedCategory.equals(record.getCategory())) {
            throw new ForbiddenException("FILE_CATEGORY_MISMATCH", "File does not belong to the required category.");
        }
        if (record.getStatus() == StoredFileStatus.PENDING_UPLOAD) {
            throw new BadRequestException("FILE_NOT_UPLOADED", "File has not been uploaded yet.");
        }
        if (record.getStatus() == StoredFileStatus.CLAIMED) {
            throw new ConflictException("FILE_ALREADY_CLAIMED", "File has already been attached.");
        }
        if (record.getStatus() == StoredFileStatus.UPLOADED) {
            Optional<CurrentUser> callerOpt = currentUserProvider.get();
            if (callerOpt.isPresent()) {
                CurrentUser caller = callerOpt.get();
                if (!caller.isStaffOrOwner()) {
                    String uploader = record.getUploadedByEmail();
                    if (uploader == null || caller.email() == null || !uploader.equalsIgnoreCase(caller.email())) {
                        throw new ForbiddenException("FILE_ACCESS_DENIED", "You cannot attach another user's uploaded file.");
                    }
                }
            }
        }
        if (!Files.exists(target)) {
            throw new ResourceNotFoundException("FILE_NOT_FOUND", "Uploaded file was not found.");
        }
        record.setStatus(StoredFileStatus.CLAIMED);
        record.setUsedBy(usedBy);
        record.setUsedAt(Instant.now());
        storedFileRepository.save(record);
    }

    @Override
    public void validateFileMetadata(String mimeType, long sizeBytes) {
        String normalizedMime = normalizeMimeType(mimeType);
        if (normalizedMime == null || !ALLOWED_MIME_TYPES.contains(normalizedMime)) {
            throw new BadRequestException("INVALID_FILE_TYPE", "Only JPG, PNG, and PDF files are allowed.");
        }
        if (sizeBytes <= 0 || sizeBytes > maxFileSizeBytes) {
            throw new BadRequestException("INVALID_FILE_SIZE", "File size must be between 1 byte and 10 MB.");
        }
    }

    @Override
    @Transactional
    public SignedUrlResponse createUploadUrl(String category, String fileName, String mimeType, long sizeBytes) {
        validateFileMetadata(mimeType, sizeBytes);
        String safeCategory = sanitizeSegment(category);
        String normalizedMime = normalizeMimeType(mimeType);
        String safeFileName = sanitizeFileName(fileName);
        String extension = extensionForMime(normalizedMime);
        String filePath = safeCategory + "/" + UUID.randomUUID() + extension;
        Instant expiresAt = Instant.now().plusSeconds(uploadTtlSeconds);

        StoredFile storedFile = StoredFile.builder()
                .filePath(filePath)
                .category(safeCategory)
                .fileName(safeFileName)
                .mimeType(normalizedMime)
                .expectedSizeBytes(sizeBytes)
                .uploadedByEmail(currentUserProvider.currentEmailOrNull())
                .status(StoredFileStatus.PENDING_UPLOAD)
                .build();
        storedFileRepository.save(storedFile);

        TokenPayload payload = new TokenPayload("PUT", filePath, normalizedMime, safeFileName, expiresAt.getEpochSecond());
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
    @Transactional
    public String saveInternalBytes(String category, String fileName, String mimeType, byte[] content) {
        long size = content == null ? 0 : content.length;
        validateFileMetadata(mimeType, size);
        String safeCategory = sanitizeSegment(category);
        String normalizedMime = normalizeMimeType(mimeType);
        String safeFileName = sanitizeFileName(fileName);
        String extension = extensionForMime(normalizedMime);
        String filePath = safeCategory + "/" + UUID.randomUUID() + extension;
        writeToDiskCreateNew(filePath, content);

        StoredFile storedFile = StoredFile.builder()
                .filePath(filePath)
                .category(safeCategory)
                .fileName(safeFileName)
                .mimeType(normalizedMime)
                .expectedSizeBytes(size)
                .actualSizeBytes(size)
                .uploadedByEmail(currentUserProvider.currentEmailOrNull())
                .uploadedAt(Instant.now())
                .status(StoredFileStatus.INTERNAL)
                .build();
        storedFileRepository.save(storedFile);
        return filePath;
    }

    @Override
    @Transactional
    public void storeByToken(String token, String contentType, byte[] content) {
        long length = content == null ? 0L : content.length;
        InputStream stream = content == null ? InputStream.nullInputStream() : new ByteArrayInputStream(content);
        storeByToken(token, contentType, length, stream);
    }

    @Override
    @Transactional
    public void storeByToken(String token, String contentType, Long contentLength, InputStream inputStream) {
        // S12: Verify link BEFORE reading any bytes from the request stream.
        TokenPayload payload = verifyToken(token, "PUT");

        // S14: Uploaded Content-Type must match the type declared when the signed link was created.
        String declaredMime = normalizeMimeType(contentType);
        if (declaredMime == null || !declaredMime.equals(payload.mimeType())) {
            throw new BadRequestException("FILE_TYPE_MISMATCH",
                    "Upload Content-Type must match the signed link type (" + payload.mimeType() + ").");
        }

        // S12: Reject obviously invalid Content-Length before touching the stream.
        if (contentLength != null) {
            if (contentLength == 0L) {
                throw new BadRequestException("INVALID_FILE_SIZE", "File size must be between 1 byte and 10 MB.");
            }
            if (contentLength > maxFileSizeBytes) {
                throw new AppException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE",
                        "File size exceeds the maximum allowed limit of " + maxFileSizeBytes + " bytes.");
            }
        }

        // S13: Enforce single-use at the database level as well.
        StoredFile storedFile = storedFileRepository.findByFilePathForUpdate(payload.filePath())
                .orElse(null);
        if (storedFile != null && storedFile.getStatus() != StoredFileStatus.PENDING_UPLOAD) {
            throw new ConflictException("UPLOAD_LINK_USED", "This upload link has already been used.");
        }

        Path target = resolveSafe(payload.filePath());
        long totalBytes = streamToDiskSingleUse(target, payload.mimeType(), inputStream);

        if (storedFile != null) {
            storedFile.setStatus(StoredFileStatus.UPLOADED);
            storedFile.setActualSizeBytes(totalBytes);
            storedFile.setUploadedAt(Instant.now());
            storedFileRepository.save(storedFile);
        }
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

    private long streamToDiskSingleUse(Path target, String expectedMime, InputStream inputStream) {
        if (inputStream == null) {
            throw new BadRequestException("INVALID_FILE_SIZE", "File size must be between 1 byte and 10 MB.");
        }
        byte[] header = new byte[MAGIC_PEEK_BYTES];
        int headerRead;
        try {
            headerRead = readUpTo(inputStream, header);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read upload stream", ex);
        }
        if (headerRead <= 0) {
            throw new BadRequestException("INVALID_FILE_SIZE", "File size must be between 1 byte and 10 MB.");
        }

        // S6: Check magic bytes before creating the file on disk.
        if (!matchesMagicBytes(expectedMime, header, headerRead)) {
            throw new BadRequestException("INVALID_FILE_CONTENT",
                    "File content does not match the declared file type (" + expectedMime + ").");
        }

        boolean created = false;
        long totalBytes = 0;
        try {
            Files.createDirectories(target.getParent());
            // S13: CREATE_NEW guarantees an existing file can never be overwritten.
            try (OutputStream out = Files.newOutputStream(target, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
                created = true;
                out.write(header, 0, headerRead);
                totalBytes += headerRead;

                byte[] buffer = new byte[STREAM_BUFFER_SIZE];
                int read;
                while ((read = inputStream.read(buffer)) != -1) {
                    totalBytes += read;
                    if (totalBytes > maxFileSizeBytes) {
                        throw new AppException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE",
                                "File size exceeds the maximum allowed limit of " + maxFileSizeBytes + " bytes.");
                    }
                    out.write(buffer, 0, read);
                }
            }
            return totalBytes;
        } catch (FileAlreadyExistsException ex) {
            throw new ConflictException("UPLOAD_LINK_USED", "This upload link has already been used.");
        } catch (AppException ex) {
            if (created) {
                deleteQuietly(target);
            }
            throw ex;
        } catch (IOException ex) {
            if (created) {
                deleteQuietly(target);
            }
            throw new IllegalStateException("Failed to write file to private storage", ex);
        }
    }

    private static int readUpTo(InputStream in, byte[] target) throws IOException {
        int total = 0;
        while (total < target.length) {
            int n = in.read(target, total, target.length - total);
            if (n == -1) {
                break;
            }
            total += n;
        }
        return total;
    }

    private static boolean matchesMagicBytes(String mimeType, byte[] data, int length) {
        return switch (mimeType) {
            case "image/jpeg" -> startsWith(data, length, JPEG_MAGIC);
            case "image/png" -> startsWith(data, length, PNG_MAGIC);
            case "application/pdf" -> startsWith(data, length, PDF_MAGIC);
            default -> false;
        };
    }

    private static boolean startsWith(byte[] data, int length, byte[] prefix) {
        if (length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }

    private void writeToDiskCreateNew(String relativePath, byte[] content) {
        Path target = resolveSafe(relativePath);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        } catch (FileAlreadyExistsException ex) {
            throw new ConflictException("UPLOAD_LINK_USED", "File already exists at this storage path.");
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to write file to private storage", ex);
        }
    }

    private static void deleteQuietly(Path target) {
        try {
            Files.deleteIfExists(target);
        } catch (IOException ignored) {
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

    private static String normalizeMimeType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        int semicolon = raw.indexOf(';');
        String base = semicolon >= 0 ? raw.substring(0, semicolon) : raw;
        return base.trim().toLowerCase(Locale.ROOT);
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
        if (segment == null) {
            return "general";
        }
        String cleaned = segment.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_-]", "");
        return cleaned.isEmpty() ? "general" : cleaned;
    }

    private String sanitizeFileName(String fileName) {
        String name = Paths.get(fileName).getFileName().toString();
        return name.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private String extensionForMime(String mimeType) {
        return switch (mimeType) {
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
