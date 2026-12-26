package com.firstgear.shared.config;

import com.firstgear.shared.entity.AppRole;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * JWT verification settings.
 *
 * <p>{@code roleMapping} translates role names issued by the identity provider that are not application roles
 * (auth-service only issues USER and ADMIN) into application roles. A blank target disables that entry.
 */
@ConfigurationProperties(prefix = "app.security")
public record JwtProperties(
        String jwksUri,
        String issuer,
        String audience,
        String roleClaimPath,
        String hmacSecret,
        List<String> allowedOrigins,
        Map<String, String> roleMapping
) {
    public JwtProperties {
        if (roleClaimPath == null || roleClaimPath.isBlank()) {
            roleClaimPath = "roles";
        }
        if (allowedOrigins == null) {
            allowedOrigins = List.of();
        } else {
            // D7: Support both YAML lists and comma-separated ALLOWED_ORIGINS env values.
            allowedOrigins = allowedOrigins.stream()
                    .flatMap(entry -> entry == null ? java.util.stream.Stream.empty()
                            : java.util.Arrays.stream(entry.split(",")))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .distinct()
                    .toList();
        }
        roleMapping = roleMapping == null ? Map.of() : Map.copyOf(normalizeMapping(roleMapping));
    }

    /**
     * External role name (upper case) to application role.
     */
    public Map<String, AppRole> roleAliases() {
        Map<String, AppRole> aliases = new LinkedHashMap<>();
        roleMapping.forEach((external, target) -> aliases.put(external, AppRole.valueOf(target)));
        return aliases;
    }

    /**
     * Fails at startup on an unknown target role, so a typo can never silently lock everybody out.
     */
    private static Map<String, String> normalizeMapping(Map<String, String> raw) {
        Map<String, String> normalized = new LinkedHashMap<>();
        raw.forEach((external, target) -> {
            if (external == null || external.isBlank() || target == null || target.isBlank()) {
                return;
            }
            String role = target.trim().toUpperCase(Locale.ROOT);
            try {
                AppRole.valueOf(role);
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("app.security.role-mapping." + external
                        + " must be one of OWNER, STAFF, INSTRUCTOR, LEARNER, PARENT but was: " + target, ex);
            }
            normalized.put(external.trim().toUpperCase(Locale.ROOT), role);
        });
        return normalized;
    }
}
