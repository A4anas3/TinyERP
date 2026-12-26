package com.firstgear.shared.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.dto.response.ErrorResponse;
import com.firstgear.shared.util.TraceIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.List;

@Component
public class RestAuthenticationEntryPoint implements AuthenticationEntryPoint {

    private final ObjectMapper objectMapper;

    public RestAuthenticationEntryPoint(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void commence(HttpServletRequest request,
                         HttpServletResponse response,
                         AuthenticationException authException) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ErrorResponse body = new ErrorResponse(
                "UNAUTHORIZED",
                "Authentication is required or the access token is invalid/expired.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        objectMapper.writeValue(response.getOutputStream(), body);
    }
}
