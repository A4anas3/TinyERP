package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.CreateSkillRequest;
import com.firstgear.training.progress.dto.request.UpdateSkillRequest;
import com.firstgear.training.progress.dto.response.SkillResponse;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.service.SkillService;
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
@RequestMapping("/api/v1/skills")
public class SkillController {

    private final SkillService skillService;

    public SkillController(SkillService skillService) {
        this.skillService = skillService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public PageResponse<SkillResponse> list(
            @RequestParam(required = false) ProgressVehicleType vehicleType,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 50) Pageable pageable
    ) {
        return skillService.list(vehicleType, active, q, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('OWNER')")
    public SkillResponse create(@Valid @RequestBody CreateSkillRequest request) {
        return skillService.create(request);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('OWNER')")
    public SkillResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateSkillRequest request) {
        return skillService.update(id, request);
    }
}
