package com.firstgear.training.schedule.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.dto.request.CloseCallTaskRequest;
import com.firstgear.training.schedule.dto.request.CreateCallTaskRequest;
import com.firstgear.training.schedule.dto.request.RecordCallRequest;
import com.firstgear.training.schedule.dto.response.CallLogResponse;
import com.firstgear.training.schedule.dto.response.CallResultResponse;
import com.firstgear.training.schedule.dto.response.CallTaskCountsResponse;
import com.firstgear.training.schedule.dto.response.CallTaskDetailResponse;
import com.firstgear.training.schedule.dto.response.CallTaskSummaryResponse;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.service.CallOutcomeService;
import com.firstgear.training.schedule.service.CallTaskService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('OWNER','STAFF')")
public class CallTaskController {

    private final CallTaskService callTaskService;
    private final CallOutcomeService callOutcomeService;

    @GetMapping("/call-tasks")
    public PageResponse<CallTaskSummaryResponse> list(
            @RequestParam(defaultValue = "DUE") String view,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) CallTaskStatus status,
            @RequestParam(required = false) CallTaskType type,
            Pageable pageable) {
        return callTaskService.list(view, date, status, type, pageable);
    }

    @GetMapping("/call-tasks/summary")
    public CallTaskCountsResponse summary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return callTaskService.summary(date);
    }

    @PostMapping("/call-tasks/next")
    public ResponseEntity<CallTaskDetailResponse> next() {
        return callTaskService.claimNext()
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/call-tasks/{id}")
    public CallTaskDetailResponse getDetail(@PathVariable UUID id) {
        return callTaskService.getDetail(id);
    }

    @PostMapping("/call-tasks/{id}/claim")
    public CallTaskDetailResponse claim(@PathVariable UUID id) {
        return callTaskService.claim(id);
    }

    @PostMapping("/call-tasks/{id}/release")
    public CallTaskSummaryResponse release(@PathVariable UUID id) {
        return callTaskService.release(id);
    }

    @PostMapping("/call-tasks/{id}/calls")
    public CallResultResponse recordCall(@PathVariable UUID id, @Valid @RequestBody RecordCallRequest req) {
        return callOutcomeService.recordCall(id, req);
    }

    @PostMapping("/call-tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public CallTaskSummaryResponse createManual(@Valid @RequestBody CreateCallTaskRequest req) {
        return callTaskService.createManual(req);
    }

    @PostMapping("/call-tasks/{id}/close")
    public CallTaskSummaryResponse close(@PathVariable UUID id, @Valid @RequestBody CloseCallTaskRequest req) {
        return callTaskService.closeTask(id, req);
    }

    @GetMapping("/call-logs")
    public PageResponse<CallLogResponse> listLogs(
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(required = false) String calledBy,
            @RequestParam(required = false) UUID lessonId,
            Pageable pageable) {
        return callTaskService.listLogs(from, to, calledBy, lessonId, pageable);
    }
}
