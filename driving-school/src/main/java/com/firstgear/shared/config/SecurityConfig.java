package com.firstgear.shared.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.security.AppJwtAuthenticationConverter;
import com.firstgear.shared.security.JwtAudienceAndRoleValidator;
import com.firstgear.shared.security.PublicRateLimitFilter;
import com.firstgear.shared.security.RestAccessDeniedHandler;
import com.firstgear.shared.security.RestAuthenticationEntryPoint;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);

    private final JwtProperties jwtProperties;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;
    private final RestAccessDeniedHandler accessDeniedHandler;
    private final ObjectMapper objectMapper;
    private final boolean apiDocsEnabled;
    private final boolean rateLimitEnabled;
    private final int publicRateLimitPerMinute;

    public SecurityConfig(JwtProperties jwtProperties,
                          RestAuthenticationEntryPoint authenticationEntryPoint,
                          RestAccessDeniedHandler accessDeniedHandler,
                          ObjectMapper objectMapper,
                          @Value("${springdoc.api-docs.enabled:false}") boolean apiDocsEnabled,
                          @Value("${app.security.public-rate-limit.enabled:true}") boolean rateLimitEnabled,
                          @Value("${app.security.public-rate-limit.max-requests-per-minute:60}") int publicRateLimitPerMinute) {
        this.jwtProperties = jwtProperties;
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
        this.objectMapper = objectMapper;
        this.apiDocsEnabled = apiDocsEnabled;
        this.rateLimitEnabled = rateLimitEnabled;
        this.publicRateLimitPerMinute = publicRateLimitPerMinute;
        warnAboutPrivilegedMappings(jwtProperties.roleAliases());
    }

    /**
     * auth-service signup is public and grants USER, so mapping USER to a staff role gives every sign-up staff access.
     */
    private static void warnAboutPrivilegedMappings(Map<String, AppRole> roleAliases) {
        AppRole userRole = roleAliases.get("USER");
        if (userRole == AppRole.OWNER || userRole == AppRole.STAFF) {
            log.warn("Role mapping USER -> {} is active: anyone who can sign up at the identity provider gets {} access. "
                    + "Set AUTH_ROLE_MAP_USER=LEARNER before opening sign-up to the public.", userRole, userRole);
        }
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtDecoder jwtDecoder) throws Exception {
        PublicRateLimitFilter rateLimitFilter =
                new PublicRateLimitFilter(rateLimitEnabled, publicRateLimitPerMinute, objectMapper);
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(eh -> eh
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .addFilterBefore(rateLimitFilter, BearerTokenAuthenticationFilter.class)
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers(
                            "/actuator/health",
                            "/actuator/health/**",
                            "/actuator/info",
                            "/api/v1/enrolment-forms/**",
                            "/api/v1/shared-reports/**",
                            "/api/v1/files/content/**"
                    ).permitAll();
                    // S18: Expose API docs only when explicitly enabled (e.g. dev profile).
                    if (apiDocsEnabled) {
                        auth.requestMatchers(
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html"
                        ).permitAll();
                    }
                    auth.requestMatchers("/api/v1/**").authenticated()
                            .anyRequest().denyAll();
                })
                .oauth2ResourceServer(oauth2 -> oauth2
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler)
                        .jwt(jwt -> jwt
                                .decoder(jwtDecoder)
                                .jwtAuthenticationConverter(AppJwtAuthenticationConverter.create(
                                        jwtProperties.roleClaimPath(), jwtProperties.roleAliases()))));
        return http.build();
    }

    @Bean
    public JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder;
        if (jwtProperties.jwksUri() != null && !jwtProperties.jwksUri().isBlank()) {
            decoder = NimbusJwtDecoder.withJwkSetUri(jwtProperties.jwksUri().trim()).build();
        } else if (jwtProperties.hmacSecret() != null && !jwtProperties.hmacSecret().isBlank()) {
            SecretKeySpec key = new SecretKeySpec(
                    jwtProperties.hmacSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        } else {
            throw new IllegalStateException("Either app.security.jwks-uri or app.security.hmac-secret must be configured");
        }

        OAuth2TokenValidator<Jwt> baseValidator =
                (jwtProperties.issuer() != null && !jwtProperties.issuer().isBlank())
                        ? JwtValidators.createDefaultWithIssuer(jwtProperties.issuer().trim())
                        : JwtValidators.createDefault();
        OAuth2TokenValidator<Jwt> combined = new DelegatingOAuth2TokenValidator<>(
                baseValidator,
                new JwtAudienceAndRoleValidator(
                        jwtProperties.audience(), jwtProperties.roleClaimPath(), jwtProperties.roleAliases())
        );
        decoder.setJwtValidator(combined);
        return decoder;
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(jwtProperties.allowedOrigins().isEmpty()
                ? List.of("http://localhost:3000", "http://localhost:5173")
                : jwtProperties.allowedOrigins());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("X-Trace-Id"));
        config.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
