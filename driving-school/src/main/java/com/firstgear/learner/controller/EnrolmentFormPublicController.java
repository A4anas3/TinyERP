package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.SignFormRequest;
import com.firstgear.learner.dto.response.EnrolmentFormResponse;
import com.firstgear.learner.dto.response.SignedFormConfirmationResponse;
import com.firstgear.learner.service.EnrolmentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public one-time signature link endpoints (no login required; protected by 48-hour SHA-256 hashed single-use token).
 */
@RestController
@RequestMapping("/api/v1/enrolment-forms")
public class EnrolmentFormPublicController {

    private final EnrolmentService enrolmentService;

    public EnrolmentFormPublicController(EnrolmentService enrolmentService) {
        this.enrolmentService = enrolmentService;
    }

    @GetMapping("/{token}")
    public EnrolmentFormResponse getForm(@PathVariable String token) {
        return enrolmentService.getFormByToken(token);
    }

    @PostMapping("/{token}")
    public SignedFormConfirmationResponse signForm(@PathVariable String token,
                                                   @Valid @RequestBody SignFormRequest request,
                                                   HttpServletRequest httpRequest) {
        return enrolmentService.signForm(token, request, httpRequest.getRemoteAddr());
    }
}
