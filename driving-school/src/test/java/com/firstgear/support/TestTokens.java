package com.firstgear.support;

import com.fasterxml.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Generates HS256 JWT tokens signed with the test secret used by IntegrationTestBase.
 */
public final class TestTokens {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    private TestTokens() {
    }

    public static String bearer(String role, String email) {
        return "Bearer " + token(role, email);
    }

    public static String bearerWithRoles(List<String> roles, String email) {
        return "Bearer " + tokenWithRoles(roles, email);
    }

    public static String token(String role, String email) {
        return tokenWithRoles(List.of(role), email);
    }

    public static String tokenWithRoles(List<String> roles, String email) {
        try {
            long now = Instant.now().getEpochSecond();
            Map<String, Object> header = Map.of("alg", "HS256", "typ", "JWT");
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("iss", IntegrationTestBase.TEST_ISSUER);
            payload.put("sub", UUID.randomUUID().toString());
            if (email != null) {
                payload.put("email", email);
            }
            payload.put("roles", roles);
            payload.put("iat", now);
            payload.put("exp", now + 3600);

            String headEnc = B64.encodeToString(MAPPER.writeValueAsBytes(header));
            String bodyEnc = B64.encodeToString(MAPPER.writeValueAsBytes(payload));
            String signingInput = headEnc + "." + bodyEnc;

            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(
                    IntegrationTestBase.TEST_HMAC_SECRET.getBytes(StandardCharsets.UTF_8),
                    "HmacSHA256"
            ));
            String sigEnc = B64.encodeToString(mac.doFinal(signingInput.getBytes(StandardCharsets.UTF_8)));
            return signingInput + "." + sigEnc;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to create test JWT", ex);
        }
    }
}
