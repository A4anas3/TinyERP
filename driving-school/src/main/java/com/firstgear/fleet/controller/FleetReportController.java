package com.firstgear.fleet.controller;

import com.firstgear.fleet.dto.response.FleetReminderResponse;
import com.firstgear.fleet.dto.response.VehicleCostResponse;
import com.firstgear.fleet.service.FleetCostService;
import com.firstgear.fleet.service.FleetReminderService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

@RestController
@RequestMapping("/api/v1/fleet")
@RequiredArgsConstructor
public class FleetReportController {

    private final FleetReminderService reminderService;
    private final FleetCostService fleetCostService;

    @GetMapping("/reminders")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public ResponseEntity<List<FleetReminderResponse>> getReminders() {
        return ResponseEntity.ok(reminderService.getActiveReminders());
    }

    @GetMapping("/costs")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<List<VehicleCostResponse>> getMonthlyCosts(
        @RequestParam(required = false) String month
    ) {
        LocalDate resolved = parseMonthParam(month);
        return ResponseEntity.ok(fleetCostService.getMonthlyCosts(resolved));
    }

    private LocalDate parseMonthParam(String month) {
        if (month == null || month.isBlank()) {
            return null;
        }
        String trimmed = month.trim();
        if (trimmed.length() == 7) {
            return YearMonth.parse(trimmed).atDay(1);
        }
        return LocalDate.parse(trimmed).withDayOfMonth(1);
    }
}
