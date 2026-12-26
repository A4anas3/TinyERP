package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.CreateQuestionRequest;
import com.firstgear.training.progress.dto.request.UpdateQuestionRequest;
import com.firstgear.training.progress.dto.response.QuestionResponse;
import com.firstgear.training.progress.entity.QuestionTopic;
import com.firstgear.training.progress.entity.QuestionVehicleType;
import com.firstgear.training.progress.service.QuestionService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/questions")
public class QuestionController {

    private final QuestionService questionService;

    public QuestionController(QuestionService questionService) {
        this.questionService = questionService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public PageResponse<QuestionResponse> list(
            @RequestParam(required = false) QuestionVehicleType vehicleType,
            @RequestParam(required = false) QuestionTopic topic,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return questionService.list(vehicleType, topic, active, q, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public QuestionResponse create(@Valid @RequestBody CreateQuestionRequest request) {
        return questionService.create(request);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public QuestionResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateQuestionRequest request) {
        return questionService.update(id, request);
    }
}
