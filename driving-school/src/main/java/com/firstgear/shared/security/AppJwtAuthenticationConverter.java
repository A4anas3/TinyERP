package com.firstgear.shared.security;

import com.firstgear.shared.entity.AppRole;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;

import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Extracts application roles (OWNER, STAFF, INSTRUCTOR, LEARNER, PARENT) from a configurable
 * dot-delimited JWT claim path (e.g. "roles" for auth-service or "app_metadata.role" for Supabase-style tokens).
 * Explicitly forbids reading from "user_metadata" because users can modify that claim themselves.
 */
public final class AppJwtAuthenticationConverter {

    private static final String ROLE_PREFIX = "ROLE_";

    private AppJwtAuthenticationConverter() {
    }

    public static JwtAuthenticationConverter create(String roleClaimPath, Map<String, AppRole> roleAliases) {
        String safePath = validateClaimPath(roleClaimPath);
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(extractAuthorities(safePath, roleAliases));
        return converter;
    }

    public static String validateClaimPath(String roleClaimPath) {
        String path = (roleClaimPath == null || roleClaimPath.isBlank()) ? "roles" : roleClaimPath.trim();
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.equals("user_metadata") || lower.startsWith("user_metadata.")) {
            throw new IllegalArgumentException("Refusing to read roles from user_metadata claim");
        }
        return path;
    }

    static Converter<Jwt, Collection<GrantedAuthority>> extractAuthorities(String roleClaimPath,
                                                                              Map<String, AppRole> roleAliases) {
        return jwt -> {
            Set<AppRole> roles = extractAppRoles(jwt, roleClaimPath, roleAliases);
            List<GrantedAuthority> authorities = new ArrayList<>(roles.size());
            for (AppRole role : roles) {
                authorities.add(new SimpleGrantedAuthority(ROLE_PREFIX + role.name()));
            }
            return authorities;
        };
    }

    /**
     * Application roles in the token. When the token carries none, names such as USER or ADMIN are translated
     * through {@code roleAliases}. Real application roles always win over aliases: auth-service gives every account
     * USER, so a learner whose token says [LEARNER, USER] must stay a LEARNER and never gain the role mapped to USER.
     */
    public static Set<AppRole> extractAppRoles(Jwt jwt, String roleClaimPath, Map<String, AppRole> roleAliases) {
        String safePath = validateClaimPath(roleClaimPath);
        Object raw = resolveClaim(jwt.getClaims(), safePath);
        if (raw == null) {
            return Set.of();
        }
        Set<AppRole> roles = EnumSet.noneOf(AppRole.class);
        Set<AppRole> aliased = EnumSet.noneOf(AppRole.class);
        if (raw instanceof String single) {
            parseRole(single, roles, aliased, roleAliases);
        } else if (raw instanceof Collection<?> list) {
            for (Object item : list) {
                if (item instanceof String s) {
                    parseRole(s, roles, aliased, roleAliases);
                }
            }
        }
        return roles.isEmpty() ? aliased : roles;
    }

    private static Object resolveClaim(Map<String, Object> claims, String dotPath) {
        String[] segments = dotPath.split("\\.");
        Object current = claims;
        for (String segment : segments) {
            if (!(current instanceof Map<?, ?> map)) {
                return null;
            }
            current = map.get(segment);
            if (current == null) {
                return null;
            }
        }
        return current;
    }

    private static void parseRole(String value,
                                  Set<AppRole> target,
                                  Set<AppRole> aliased,
                                  Map<String, AppRole> roleAliases) {
        if (value == null) {
            return;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (normalized.startsWith(ROLE_PREFIX)) {
            normalized = normalized.substring(ROLE_PREFIX.length());
        }
        if (normalized.isEmpty()) {
            return;
        }
        try {
            target.add(AppRole.valueOf(normalized));
        } catch (IllegalArgumentException ignored) {
            // Not an application role: translate it if configured, otherwise ignore it (e.g. "authenticated").
            AppRole mapped = roleAliases.get(normalized);
            if (mapped != null) {
                aliased.add(mapped);
            }
        }
    }
}
