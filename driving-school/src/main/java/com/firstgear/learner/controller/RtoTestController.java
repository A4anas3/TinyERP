package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.RecordTestResultRequest;
import com.firstgear.learner.dto.response.RtoTestResponse;
import com.firstgear.learner.service.RtoTestService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/rto-tests")
@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
public class RtoTestController {

    private final RtoTestService rtoTestService;

    public RtoTestController(RtoTestService rtoTestService) {
        this.rtoTestService = rtoTestService;
    }

    @PostMapping("/{id}/result")
    public RtoTestResponse recordResult(@PathVariable UUID id,
                                        @Valid @RequestBody RecordTestResultRequest request) {
        return rtoTestService.recordResult(id, request);
    }
}
