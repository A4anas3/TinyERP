package com.firstgear.shared.controller;

import com.firstgear.shared.dto.request.SampleValidationRequest;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Lightweight foundation verification endpoints (Prompt 0 section 9).
 */
@RestController
@RequestMapping("/api/v1")
public class FoundationSampleController {

    private final CurrentUserProvider currentUserProvider;

    public FoundationSampleController(CurrentUserProvider currentUserProvider) {
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping("/health/me")
    public CurrentUser me() {
        return currentUserProvider.require();
    }

    @PostMapping("/samples/validate")
    public Map<String, Object> validateSample(@Valid @RequestBody SampleValidationRequest request) {
        return Map.of(
                "valid", true,
                "name", request.name(),
                "email", request.email()
        );
    }
}
