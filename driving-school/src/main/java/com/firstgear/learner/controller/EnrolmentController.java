package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.CancelEnrolmentRequest;
import com.firstgear.learner.dto.request.CreateEnrolmentRequest;
import com.firstgear.learner.dto.response.EnrolmentFormLinkResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.service.EnrolmentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/enrolments")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class EnrolmentController {

    private final EnrolmentService enrolmentService;

    public EnrolmentController(EnrolmentService enrolmentService) {
        this.enrolmentService = enrolmentService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public EnrolmentResponse create(@Valid @RequestBody CreateEnrolmentRequest request) {
        return enrolmentService.create(request);
    }

    @PostMapping("/{id}/send-form")
    public EnrolmentFormLinkResponse sendForm(@PathVariable UUID id) {
        return enrolmentService.sendForm(id);
    }

    @PostMapping("/{id}/activate")
    public EnrolmentResponse activate(@PathVariable UUID id) {
        return enrolmentService.activate(id);
    }

    @PostMapping("/{id}/cancel")
    public EnrolmentResponse cancel(@PathVariable UUID id,
                                    @Valid @RequestBody CancelEnrolmentRequest request) {
        return enrolmentService.cancel(id, request);
    }
}
