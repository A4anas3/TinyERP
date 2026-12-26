package com.firstgear.finance.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record DashboardResponse(
        LocalDate from,
        LocalDate to,
        PeriodMetrics selectedPeriod,
        PeriodMetrics today,
        PeriodMetrics thisWeek,
        PeriodMetrics thisMonth,
        List<CourseIncomeRow> incomeByCourse,
        List<TypeIncomeRow> incomeByType,
        BigDecimal totalDue,
        BigDecimal overdueAmount,
        List<DueResponse> topDues,
        BigDecimal conversionRatePercent,
        BigDecimal firstTryPassRatePercent,
        List<VehicleCostRow> costByVehicle,
        List<InstructorHoursRow> instructorHours
) {
    /**
     * Billed ("earned") and received ("cash in") figures are kept strictly separate.
     * Government fees are NEVER included in billedNet.
     */
    public record PeriodMetrics(
            BigDecimal billedNet,
            BigDecimal gstBilled,
            BigDecimal governmentFeesBilled,
            BigDecimal receivedCash,
            BigDecimal receivedCard,
            BigDecimal receivedUpi,
            BigDecimal receivedTotal,
            BigDecimal refunds,
            BigDecimal netReceived,
            BigDecimal expenses,
            int enquiries,
            int enquiriesConverted,
            int enrolments,
            int lessonsCompleted,
            int lessonsLateCancelled,
            int lessonsNoShow,
            int breakdowns,
            int firstTestsTaken,
            int firstTestsPassed
    ) {}

    public record CourseIncomeRow(
            String courseCode,
            String courseName,
            int enrolments,
            BigDecimal billedNet
    ) {}

    public record TypeIncomeRow(
            String incomeType,
            BigDecimal billedNet
    ) {}

    public record VehicleCostRow(
            String vehicleCode,
            BigDecimal totalCost
    ) {}

    public record InstructorHoursRow(
            UUID instructorId,
            String instructorName,
            long lessonsCount,
            long totalMinutes,
            BigDecimal totalHours,
            BigDecimal totalAmount
    ) {}
}
