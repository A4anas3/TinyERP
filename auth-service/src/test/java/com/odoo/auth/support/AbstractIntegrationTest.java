package com.odoo.auth.support;

import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;
import com.odoo.auth.user.repository.RoleRepository;
import com.odoo.auth.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(AbstractIntegrationTest.StubsConfig.class)
public abstract class AbstractIntegrationTest {

    protected static final String TEST_ISSUER = "http://auth.test.local";
    protected static final String TEST_KID = "auth-test-key-1";
    protected static final String TEST_FRONTEND_URL = "http://localhost:3000";

    protected static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18-alpine");
    protected static final KeyPair TEST_KEY_PAIR = generateRsaKeyPair();
    protected static final Path KEY_DIR = writePemKeyFiles(TEST_KEY_PAIR);

    private static final AtomicInteger IP_SEQUENCE = new AtomicInteger(1);

    static {
        POSTGRES.start();
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try {
                Files.deleteIfExists(KEY_DIR.resolve("private.pem"));
                Files.deleteIfExists(KEY_DIR.resolve("public.pem"));
                Files.deleteIfExists(KEY_DIR);
            } catch (IOException ignored) {
                // Best-effort cleanup of ephemeral test key files.
            }
        }));
    }

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("app.jwt.issuer", () -> TEST_ISSUER);
        registry.add("app.jwt.kid", () -> TEST_KID);
        registry.add("app.jwt.private-key-path", () -> KEY_DIR.resolve("private.pem").toString());
        registry.add("app.jwt.public-key-path", () -> KEY_DIR.resolve("public.pem").toString());
        registry.add("app.frontend-url", () -> TEST_FRONTEND_URL);
        registry.add("app.google.client-id", () -> "test-google-client-id.apps.googleusercontent.com");
    }

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected JdbcTemplate jdbcTemplate;

    @Autowired
    protected UserRepository userRepository;

    @Autowired
    protected RoleRepository roleRepository;

    @Autowired
    protected CapturingEmailSender capturingEmailSender;

    @Autowired
    protected StubGoogleIdTokenVerifier stubGoogleIdTokenVerifier;

    @BeforeEach
    void resetState() {
        jdbcTemplate.execute("TRUNCATE TABLE oauth_accounts, refresh_tokens, email_tokens, user_roles, users CASCADE");
        capturingEmailSender.clear();
        stubGoogleIdTokenVerifier.clear();
    }

    protected static String nextClientIp() {
        int n = IP_SEQUENCE.getAndIncrement();
        int b = (n / (250 * 250)) % 250;
        int c = (n / 250) % 250;
        int d = (n % 250) + 1;
        return "10." + b + "." + c + "." + d;
    }

    protected static RSAPublicKey testPublicKey() {
        return (RSAPublicKey) TEST_KEY_PAIR.getPublic();
    }

    protected String toJson(Object value) {
        return objectMapper.writeValueAsString(value);
    }

    protected MvcResult postJson(String path, Object body, String clientIp) throws Exception {
        return mockMvc.perform(post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(body))
                        .with(req -> {
                            req.setRemoteAddr(clientIp);
                            return req;
                        }))
                .andReturn();
    }

    protected UUID signupUser(String email, String password, String fullName) throws Exception {
        MvcResult result = mockMvc.perform(post("/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of(
                                "email", email,
                                "password", password,
                                "fullName", fullName
                        )))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isCreated())
                .andReturn();
        String id = objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asString();
        return UUID.fromString(id);
    }

    protected UUID signupAndVerifyUser(String email, String password, String fullName) throws Exception {
        UUID userId = signupUser(email, password, fullName);
        String token = capturingEmailSender.latestVerificationToken(email);
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", token))))
                .andExpect(status().isOk());
        return userId;
    }

    protected TokenResponse loginUser(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of(
                                "email", email,
                                "password", password
                        )))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), TokenResponse.class);
    }

    protected void grantRoleDirectly(UUID userId, String roleName) {
        User user = userRepository.findWithRolesById(userId).orElseThrow();
        Role role = roleRepository.findByName(roleName).orElseThrow();
        user.addRole(role);
        userRepository.saveAndFlush(user);
    }

    private static KeyPair generateRsaKeyPair() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate RSA test keypair", ex);
        }
    }

    private static Path writePemKeyFiles(KeyPair keyPair) {
        try {
            Path dir = Files.createTempDirectory("auth-service-test-keys-");
            String privatePem = toPem("PRIVATE KEY", keyPair.getPrivate().getEncoded());
            String publicPem = toPem("PUBLIC KEY", keyPair.getPublic().getEncoded());
            Files.writeString(dir.resolve("private.pem"), privatePem, StandardCharsets.UTF_8);
            Files.writeString(dir.resolve("public.pem"), publicPem, StandardCharsets.UTF_8);
            return dir;
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to write temporary PEM test key files", ex);
        }
    }

    private static String toPem(String type, byte[] encoded) {
        String base64 = Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.UTF_8)).encodeToString(encoded);
        return "-----BEGIN " + type + "-----\n" + base64 + "\n-----END " + type + "-----\n";
    }

    @TestConfiguration
    static class StubsConfig {

        @Bean
        @Primary
        CapturingEmailSender capturingEmailSender() {
            return new CapturingEmailSender();
        }

        @Bean
        @Primary
        StubGoogleIdTokenVerifier stubGoogleIdTokenVerifier() {
            return new StubGoogleIdTokenVerifier();
        }
    }
}
