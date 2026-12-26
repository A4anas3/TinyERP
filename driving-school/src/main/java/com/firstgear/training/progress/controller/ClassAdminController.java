package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.BookPlaceRequest;
import com.firstgear.training.progress.dto.request.CancelClassRequest;
import com.firstgear.training.progress.dto.request.CreateClassRequest;
import com.firstgear.training.progress.dto.request.MarkAttendanceRequest;
import com.firstgear.training.progress.dto.request.UpdateClassRequest;
import com.firstgear.training.progress.dto.response.ClassBookingResponse;
import com.firstgear.training.progress.dto.response.ClassSummaryResponse;
import com.firstgear.training.progress.entity.ClassSessionStatus;
import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.service.ClassService;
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

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class ClassAdminController {

    private final ClassService classService;

    public ClassAdminController(ClassService classService) {
        this.classService = classService;
    }

    @PostMapping("/classes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public List<ClassSummaryResponse> create(@Valid @RequestBody CreateClassRequest request) {
        return classService.create(request);
    }

    @GetMapping("/classes")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public PageResponse<ClassSummaryResponse> list(
            @RequestParam(required = false) ClassSessionType sessionType,
            @RequestParam(required = false) ClassSessionStatus status,
            @RequestParam(required = false) ProgressVehicleType vehicleType,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return classService.list(sessionType, status, vehicleType, from, to, pageable);
    }

    @GetMapping("/classes/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public ClassSummaryResponse get(@PathVariable UUID id) {
        return classService.get(id);
    }

    @PatchMapping("/classes/{id}")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ClassSummaryResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateClassRequest request) {
        return classService.update(id, request);
    }

    @PostMapping("/classes/{id}/cancel")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ClassSummaryResponse cancel(@PathVariable UUID id, @Valid @RequestBody CancelClassRequest request) {
        return classService.cancelClass(id, request);
    }

    @PostMapping("/classes/{id}/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ClassBookingResponse book(@PathVariable UUID id, @Valid @RequestBody BookPlaceRequest request) {
        return classService.bookByStaff(id, request);
    }

    @PostMapping("/class-bookings/{id}/cancel")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ClassBookingResponse cancelBooking(@PathVariable UUID id) {
        return classService.cancelBookingByStaff(id);
    }

    @GetMapping("/classes/{id}/bookings")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public PageResponse<ClassBookingResponse> listBookings(
            @PathVariable UUID id,
            @PageableDefault(size = 50) Pageable pageable
    ) {
        return classService.listBookings(id, pageable);
    }

    @PostMapping("/classes/{id}/attendance")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public List<ClassBookingResponse> markAttendance(
            @PathVariable UUID id,
            @Valid @RequestBody MarkAttendanceRequest request
    ) {
        return classService.markAttendance(id, request);
    }
}
