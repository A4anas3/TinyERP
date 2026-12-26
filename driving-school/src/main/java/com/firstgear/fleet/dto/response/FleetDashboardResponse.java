package com.firstgear.fleet.dto.response;

import java.util.List;

public record FleetDashboardResponse(
    long totalVehicles,
    long totalCars,
    long totalScooters,
    long availableCount,
    long insuranceExpiredCount,
    long inServiceCount,
    long breakdownCount,
    long retiredCount,
    long openBreakdowns,
    long expiredPapersCount,
    long papersExpiringIn30DaysCount,
    long servicesDueSoonCount,
    long unpaidFinesCount,
    List<FleetReminderResponse> urgentReminders
) {
}
