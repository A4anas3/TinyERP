package com.firstgear.shared;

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
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.FileStorageService;
import com.firstgear.shared.service.LocalPrivateFileStorageService;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class Wp1FileStorageSecurityTest extends IntegrationTestBase {

    private static final byte[] VALID_PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=");
    private static final byte[] VALID_JPEG = new byte[]{
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46
    };
    private static final byte[] VALID_PDF = "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n".getBytes(StandardCharsets.UTF_8);

    @Autowired
    private FileStorageService fileStorageService;

    @Autowired
    private StoredFileRepository storedFileRepository;

    @Autowired
    private CurrentUserProvider currentUserProvider;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void s5_refusesMissingOrDefaultSigningSecretOutsideDevProfile() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        StorageProperties blankProps = new StorageProperties(STORAGE_DIR.toString(), "", 900, 300, 10_485_760);
        StorageProperties defaultProps = new StorageProperties(
                STORAGE_DIR.toString(), LocalPrivateFileStorageService.KNOWN_DEFAULT_SECRET, 900, 300, 10_485_760);
        StorageProperties shortProps = new StorageProperties(STORAGE_DIR.toString(), "too-short", 900, 300, 10_485_760);

        assertThatThrownBy(() -> new LocalPrivateFileStorageService(
                blankProps, objectMapper, storedFileRepository, currentUserProvider, prodEnv))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new LocalPrivateFileStorageService(
                defaultProps, objectMapper, storedFileRepository, currentUserProvider, prodEnv))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new LocalPrivateFileStorageService(
                shortProps, objectMapper, storedFileRepository, currentUserProvider, prodEnv))
                .isInstanceOf(IllegalStateException.class);

        // Dev profile allows startup even with blank or default secret
        MockEnvironment devEnv = new MockEnvironment();
        devEnv.setActiveProfiles("dev");
        LocalPrivateFileStorageService devServiceBlank = new LocalPrivateFileStorageService(
                blankProps, objectMapper, storedFileRepository, currentUserProvider, devEnv);
        LocalPrivateFileStorageService devServiceDefault = new LocalPrivateFileStorageService(
                defaultProps, objectMapper, storedFileRepository, currentUserProvider, devEnv);
        assertThat(devServiceBlank).isNotNull();
        assertThat(devServiceDefault).isNotNull();
    }

    @Test
    void s12_rejects30MbUploadWithBadTokenOrOversizedHeaderWithoutReadingStream() {
        AtomicLong bytesRead = new AtomicLong(0);
        InputStream counting30MbStream = new CountingInputStream(30L * 1024 * 1024, bytesRead);

        assertThatThrownBy(() -> fileStorageService.storeByToken(
                "bad.token", "application/pdf", 30L * 1024 * 1024, counting30MbStream))
                .isInstanceOf(ForbiddenException.class);
        assertThat(bytesRead.get()).isZero();

        authenticateAs("LEARNER", "s12@example.test");
        SignedUrlResponse upload = fileStorageService.createUploadUrl(
                "learner-docs", "big.pdf", "application/pdf", 1024);
        String token = extractToken(upload.url());

        assertThatThrownBy(() -> fileStorageService.storeByToken(
                token, "application/pdf", 30L * 1024 * 1024, counting30MbStream))
                .isInstanceOf(AppException.class)
                .hasMessageContaining("exceeds");
        assertThat(bytesRead.get()).isZero();
        SecurityContextHolder.clearContext();
    }

    @Test
    void s12_chunkedUploadExceedingLimitAbortsAndDeletesPartialFile() {
        authenticateAs("LEARNER", "s12chunk@example.test");
        SignedUrlResponse upload = fileStorageService.createUploadUrl(
                "learner-docs", "chunked.pdf", "application/pdf", 1024);
        String token = extractToken(upload.url());

        AtomicLong bytesRead = new AtomicLong(0);
        InputStream chunkedStream = new PrefixThenBytesStream(VALID_PDF, 11L * 1024 * 1024, bytesRead);

        assertThatThrownBy(() -> fileStorageService.storeByToken(token, "application/pdf", null, chunkedStream))
                .isInstanceOf(AppException.class);
        assertThat(bytesRead.get()).isLessThan(11L * 1024 * 1024);
        assertThat(Files.exists(STORAGE_DIR.resolve(upload.filePath()))).isFalse();
        SecurityContextHolder.clearContext();
    }

    @Test
    void s13_uploadLinkWorksOnlyOnceAndCannotBeReplaced() throws Exception {
        String responseBody = mockMvc.perform(post("/api/v1/files/upload-url")
                        .header("Authorization", TestTokens.bearer("LEARNER", "s13@example.test"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"category":"learner-docs","fileName":"id.png","mimeType":"image/png","sizeBytes":68}
                                """))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        SignedUrlResponse signed = objectMapper.readValue(responseBody, SignedUrlResponse.class);

        mockMvc.perform(put(signed.url())
                        .contentType("image/png")
                        .content(VALID_PNG))
                .andExpect(status().isNoContent());

        // Second upload to the same signed link must fail with 409
        mockMvc.perform(put(signed.url())
                        .contentType("image/png")
                        .content(VALID_PNG))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("UPLOAD_LINK_USED"));

        Path savedFile = STORAGE_DIR.resolve(signed.filePath());
        assertThat(Files.readAllBytes(savedFile)).isEqualTo(VALID_PNG);

        StoredFile record = storedFileRepository.findByFilePath(signed.filePath()).orElseThrow();
        assertThat(record.getStatus()).isEqualTo(StoredFileStatus.UPLOADED);
        assertThat(record.getActualSizeBytes()).isEqualTo(VALID_PNG.length);
        assertThat(record.getUploadedByEmail()).isEqualTo("s13@example.test");
    }

    @Test
    void s6_and_s14_validatesMagicBytesAndMatchingContentType() throws Exception {
        authenticateAs("LEARNER", "s6@example.test");
        SignedUrlResponse pdfUpload = fileStorageService.createUploadUrl(
                "learner-docs", "fake.pdf", "application/pdf", 100);
        String pdfToken = extractToken(pdfUpload.url());

        // S14: Wrong Content-Type header rejected
        mockMvc.perform(put(pdfUpload.url())
                        .contentType("image/png")
                        .content(VALID_PNG))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("FILE_TYPE_MISMATCH"));

        // S14: Missing Content-Type rejected
        assertThatThrownBy(() -> fileStorageService.storeByToken(pdfToken, null, VALID_PDF))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Content-Type");

        // S6: Plain text pretending to be PDF rejected
        byte[] plainText = "not really a pdf document".getBytes(StandardCharsets.UTF_8);
        mockMvc.perform(put(pdfUpload.url())
                        .contentType("application/pdf")
                        .content(plainText))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILE_CONTENT"));

        // Valid PDF succeeds
        mockMvc.perform(put(pdfUpload.url())
                        .contentType("application/pdf")
                        .content(VALID_PDF))
                .andExpect(status().isNoContent());

        // Valid JPEG succeeds
        SignedUrlResponse jpgUpload = fileStorageService.createUploadUrl(
                "learner-docs", "photo.jpg", "image/jpeg", VALID_JPEG.length);
        mockMvc.perform(put(jpgUpload.url())
                        .contentType("image/jpeg")
                        .content(VALID_JPEG))
                .andExpect(status().isNoContent());

        SecurityContextHolder.clearContext();
    }

    @Test
    void l11_claimUploadEnforcesOwnershipCategoryStatusAndSingleUse() {
        // Learner A requests upload URL
        authenticateAs("LEARNER", "alice@example.test");
        SignedUrlResponse upload = fileStorageService.createUploadUrl(
                "learner-docs", "alice.png", "image/png", VALID_PNG.length);
        String token = extractToken(upload.url());

        // Cannot claim before upload completes
        assertThatThrownBy(() -> fileStorageService.claimUpload(upload.filePath(), "learner-docs", "doc:1"))
                .isInstanceOf(BadRequestException.class);

        fileStorageService.storeByToken(token, "image/png", VALID_PNG);
        assertThat(storedFileRepository.findByFilePath(upload.filePath()).orElseThrow().getUploadedByEmail())
                .isEqualTo("alice@example.test");

        // Learner B cannot claim Learner A's file
        authenticateAs("LEARNER", "bob@example.test");
        assertThatThrownBy(() -> fileStorageService.claimUpload(upload.filePath(), "learner-docs", "doc:bob"))
                .isInstanceOf(ForbiddenException.class);

        // Wrong category refused
        authenticateAs("LEARNER", "alice@example.test");
        assertThatThrownBy(() -> fileStorageService.claimUpload(upload.filePath(), "vehicle-docs", "doc:alice"))
                .isInstanceOf(ForbiddenException.class);

        // Unknown file path refused
        assertThatThrownBy(() -> fileStorageService.claimUpload("learner-docs/unknown.png", "learner-docs", "doc:x"))
                .isInstanceOf(ResourceNotFoundException.class);

        // Owner learner claims it once
        fileStorageService.claimUpload(upload.filePath(), "learner-docs", "doc:alice");
        StoredFile claimed = storedFileRepository.findByFilePath(upload.filePath()).orElseThrow();
        assertThat(claimed.getStatus()).isEqualTo(StoredFileStatus.CLAIMED);
        assertThat(claimed.getUsedBy()).isEqualTo("doc:alice");

        // Second claim refused with 409
        assertThatThrownBy(() -> fileStorageService.claimUpload(upload.filePath(), "learner-docs", "doc:alice2"))
                .isInstanceOf(ConflictException.class);

        // Staff can claim a learner's uploaded file
        SignedUrlResponse staffTestUpload = fileStorageService.createUploadUrl(
                "learner-docs", "alice2.png", "image/png", VALID_PNG.length);
        fileStorageService.storeByToken(extractToken(staffTestUpload.url()), "image/png", VALID_PNG);
        authenticateAs("STAFF", "staff@example.test");
        fileStorageService.claimUpload(staffTestUpload.filePath(), "learner-docs", "doc:staff-attached");

        SecurityContextHolder.clearContext();
    }

    private static String extractToken(String signedUrl) {
        return signedUrl.substring(signedUrl.lastIndexOf('/') + 1);
    }

    private static void authenticateAs(String role, String email) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("test-" + email)
                .header("alg", "HS256")
                .issuer(TEST_ISSUER)
                .subject("sub-" + email)
                .claim("email", email)
                .claim("roles", List.of(role))
                .issuedAt(now)
                .expiresAt(now.plusSeconds(3600))
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private static final class CountingInputStream extends InputStream {
        private final long maxBytes;
        private final AtomicLong readCounter;
        private long pos = 0;

        CountingInputStream(long maxBytes, AtomicLong readCounter) {
            this.maxBytes = maxBytes;
            this.readCounter = readCounter;
        }

        @Override
        public int read() {
            if (pos >= maxBytes) return -1;
            pos++;
            readCounter.incrementAndGet();
            return 0x41;
        }

        @Override
        public int read(byte[] b, int off, int len) {
            if (pos >= maxBytes) return -1;
            int toRead = (int) Math.min(len, maxBytes - pos);
            pos += toRead;
            readCounter.addAndGet(toRead);
            return toRead;
        }
    }

    private static final class PrefixThenBytesStream extends InputStream {
        private final ByteArrayInputStream prefix;
        private final CountingInputStream rest;

        PrefixThenBytesStream(byte[] prefixBytes, long extraBytes, AtomicLong readCounter) {
            this.prefix = new ByteArrayInputStream(prefixBytes);
            this.rest = new CountingInputStream(extraBytes, readCounter);
        }

        @Override
        public int read() throws IOException {
            int b = prefix.read();
            return b != -1 ? b : rest.read();
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            int n = prefix.read(b, off, len);
            return n != -1 ? n : rest.read(b, off, len);
        }
    }
}
