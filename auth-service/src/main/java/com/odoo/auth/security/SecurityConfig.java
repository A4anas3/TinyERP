package com.odoo.auth.security;

import com.odoo.auth.config.AppGoogleProperties;
import com.odoo.auth.config.AppMailProperties;
import com.odoo.auth.config.AppSecurityProperties;
import com.odoo.auth.config.JwtProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableConfigurationProperties({
        JwtProperties.class,
        AppSecurityProperties.class,
        AppMailProperties.class,
        AppGoogleProperties.class
})
public class SecurityConfig {

    private static final int BCRYPT_STRENGTH = 12;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(BCRYPT_STRENGTH);
    }

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        return JwtRoleAuthenticationConverter.create();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.frontend-url}") String frontendUrl,
            @Value("${app.security.allowed-origins:}") String allowedOrigins
    ) {
        List<String> origins = resolveAllowedOrigins(frontendUrl, allowedOrigins);

        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        configuration.setAllowCredentials(false);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtDecoder jwtDecoder,
            JwtAuthenticationConverter jwtAuthenticationConverter,
            AppSecurityProperties securityProperties,
            ObjectMapper objectMapper
    ) throws Exception {
        JsonSecurityErrorHandlers errorHandlers = new JsonSecurityErrorHandlers(objectMapper);
        RateLimitFilter rateLimitFilter = new RateLimitFilter(
                securityProperties.rateLimit().requestsPerMinute(),
                securityProperties.trustForwardedFor(),
                objectMapper,
                Clock.systemUTC()
        );

        return http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .addFilterAfter(rateLimitFilter, CorsFilter.class)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/auth/me").authenticated()
                        .requestMatchers("/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/.well-known/jwks.json").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/admin/**").hasAnyRole("ADMIN", "OWNER", "STAFF")
                        .anyRequest().authenticated()
                )
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt
                                .decoder(jwtDecoder)
                                .jwtAuthenticationConverter(jwtAuthenticationConverter)
                        )
                        .authenticationEntryPoint(errorHandlers.authenticationEntryPoint())
                        .accessDeniedHandler(errorHandlers.accessDeniedHandler())
                )
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(errorHandlers.authenticationEntryPoint())
                        .accessDeniedHandler(errorHandlers.accessDeniedHandler())
                )
                .build();
    }

    private static List<String> resolveAllowedOrigins(String frontendUrl, String allowedOrigins) {
        Set<String> origins = new LinkedHashSet<>();
        if (allowedOrigins != null && !allowedOrigins.isBlank()) {
            for (String candidate : allowedOrigins.split(",")) {
                String trimmed = candidate.trim();
                if (!trimmed.isEmpty()) {
                    origins.add(normalizeFrontendOrigin(trimmed, "ALLOWED_ORIGINS (app.security.allowed-origins)"));
                }
            }
        }
        origins.add(normalizeFrontendOrigin(frontendUrl, "FRONTEND_URL (app.frontend-url)"));
        return List.copyOf(origins);
    }

    private static String normalizeFrontendOrigin(String rawOrigin, String propertyName) {
        if (rawOrigin == null || rawOrigin.isBlank()) {
            throw new IllegalStateException("Missing required configuration: " + propertyName);
        }
        String origin = rawOrigin.trim();
        while (origin.endsWith("/")) {
            origin = origin.substring(0, origin.length() - 1);
        }
        if (origin.isEmpty() || "*".equals(origin)) {
            throw new IllegalStateException(propertyName + " must be an explicit origin, not blank or '*'");
        }
        return origin;
    }
}
