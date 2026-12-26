package com.firstgear.shared.controller;

import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Authenticated caller identity check endpoint (/api/v1/health/me).
 * S19: Legacy /samples/validate endpoint was removed.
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
}
