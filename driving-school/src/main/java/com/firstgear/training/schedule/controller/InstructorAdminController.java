package com.firstgear.training.schedule.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.dto.request.AddLeaveRequest;
import com.firstgear.training.schedule.dto.request.CreateInstructorRequest;
import com.firstgear.training.schedule.dto.request.SetRateRequest;
import com.firstgear.training.schedule.dto.request.SetShiftsRequest;
import com.firstgear.training.schedule.dto.request.UpdateInstructorRequest;
import com.firstgear.training.schedule.dto.response.InstructorDetailResponse;
import com.firstgear.training.schedule.dto.response.InstructorRateResponse;
import com.firstgear.training.schedule.dto.response.InstructorSummaryResponse;
import com.firstgear.training.schedule.dto.response.LeaveResponse;
import com.firstgear.training.schedule.service.InstructorService;
import com.firstgear.training.schedule.service.LeaveService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InstructorAdminController {

    private final InstructorService instructorService;
    private final LeaveService leaveService;

    @PostMapping("/instructors")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public InstructorDetailResponse create(@Valid @RequestBody CreateInstructorRequest req) {
        return instructorService.create(req);
    }

    @GetMapping("/instructors")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public PageResponse<InstructorSummaryResponse> list(
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String q,
            Pageable pageable) {
        return instructorService.list(active, q, pageable);
    }

    @GetMapping("/instructors/{id}")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public InstructorDetailResponse get(@PathVariable UUID id) {
        return instructorService.get(id);
    }

    @PatchMapping("/instructors/{id}")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public InstructorDetailResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateInstructorRequest req) {
        return instructorService.update(id, req);
    }

    @PutMapping("/instructors/{id}/shifts")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public InstructorDetailResponse setShifts(@PathVariable UUID id, @Valid @RequestBody SetShiftsRequest req) {
        return instructorService.setShifts(id, req);
    }

    @PostMapping("/instructors/{id}/leave")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public LeaveResponse addLeave(@PathVariable UUID id, @Valid @RequestBody AddLeaveRequest req) {
        return leaveService.addLeave(id, req);
    }

    @GetMapping("/instructors/{id}/leave")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public List<LeaveResponse> listLeave(@PathVariable UUID id) {
        return leaveService.listLeave(id);
    }

    @DeleteMapping("/leave/{id}")
    @PreAuthorize("hasAnyRole('OWNER','STAFF')")
    public LeaveResponse cancelLeave(@PathVariable UUID id) {
        return leaveService.cancelLeave(id);
    }

    @PutMapping("/instructors/{id}/rate")
    @PreAuthorize("hasRole('OWNER')")
    public InstructorRateResponse setRate(@PathVariable UUID id, @Valid @RequestBody SetRateRequest req) {
        return instructorService.setRate(id, req);
    }

    @GetMapping("/instructors/{id}/rates")
    @PreAuthorize("hasRole('OWNER')")
    public List<InstructorRateResponse> listRates(@PathVariable UUID id) {
        return instructorService.listRates(id);
    }
}
