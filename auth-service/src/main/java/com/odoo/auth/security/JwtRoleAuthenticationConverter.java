package com.odoo.auth.security;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

final class JwtRoleAuthenticationConverter {

    private static final String ROLES_CLAIM = "roles";
    private static final String ROLE_PREFIX = "ROLE_";

    private JwtRoleAuthenticationConverter() {
    }

    static JwtAuthenticationConverter create() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(extractRoleAuthorities());
        return converter;
    }

    static Converter<Jwt, Collection<GrantedAuthority>> extractRoleAuthorities() {
        return jwt -> {
            Object rawRoles = jwt.getClaim(ROLES_CLAIM);
            if (!(rawRoles instanceof Collection<?> roleValues)) {
                return List.of();
            }
            List<GrantedAuthority> authorities = new ArrayList<>(roleValues.size());
            for (Object value : roleValues) {
                if (value instanceof String role) {
                    String trimmed = role.trim();
                    if (!trimmed.isEmpty()) {
                        authorities.add(new SimpleGrantedAuthority(ROLE_PREFIX + trimmed));
                    }
                }
            }
            return authorities;
        };
    }
}
