package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.CancelEnrolmentRequest;
import com.firstgear.learner.dto.request.CreateEnrolmentRequest;
import com.firstgear.learner.dto.response.EnrolmentFormLinkResponse;
import com.firstgear.learner.dto.response.EnrolmentResponse;
import com.firstgear.learner.entity.EnrolmentStatus;
import com.firstgear.learner.service.EnrolmentService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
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

    @GetMapping
    public PageResponse<EnrolmentResponse> list(
            @RequestParam(required = false) EnrolmentStatus status,
            @RequestParam(required = false) UUID learnerId,
            @RequestParam(required = false) String courseCode,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return enrolmentService.list(status, learnerId, courseCode, q, pageable);
    }

    @GetMapping("/{id}")
    public EnrolmentResponse getDetail(@PathVariable UUID id) {
        return enrolmentService.getDetail(id);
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
