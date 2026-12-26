package com.firstgear.shared.security;

import com.firstgear.shared.config.JwtProperties;
import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.UnauthorizedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Component
public class CurrentUserProvider {

    private static final List<AppRole> ROLE_PRIORITY = List.of(
            AppRole.OWNER,
            AppRole.STAFF,
            AppRole.INSTRUCTOR,
            AppRole.LEARNER,
            AppRole.PARENT
    );

    private final JwtProperties jwtProperties;

    public CurrentUserProvider(JwtProperties jwtProperties) {
        this.jwtProperties = jwtProperties;
    }

    public CurrentUser require() {
        return get().orElseThrow(() -> new UnauthorizedException("UNAUTHENTICATED", "Authentication is required."));
    }

    public Optional<CurrentUser> get() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof Jwt jwt)) {
            return Optional.empty();
        }
        String sub = jwt.getSubject();
        String rawEmail = jwt.getClaimAsString("email");
        String email = rawEmail == null ? null : rawEmail.trim().toLowerCase(Locale.ROOT);
        Set<AppRole> roles = AppJwtAuthenticationConverter.extractAppRoles(
                jwt, jwtProperties.roleClaimPath(), jwtProperties.roleAliases());
        if (roles.isEmpty()) {
            throw new ForbiddenException("MISSING_ROLE", "Authenticated token has no valid application role.");
        }
        AppRole primary = ROLE_PRIORITY.stream()
                .filter(roles::contains)
                .findFirst()
                .orElseThrow(() -> new ForbiddenException("MISSING_ROLE", "Authenticated token has no valid application role."));
        return Optional.of(new CurrentUser(sub, email, primary, roles));
    }

    public String currentEmailOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof Jwt jwt)) {
            return null;
        }
        String rawEmail = jwt.getClaimAsString("email");
        return rawEmail == null ? null : rawEmail.trim().toLowerCase(Locale.ROOT);
    }
}
