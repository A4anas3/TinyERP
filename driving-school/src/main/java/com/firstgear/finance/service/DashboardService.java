package com.firstgear.finance.service;

import com.firstgear.finance.dto.response.DashboardResponse;
import com.firstgear.finance.dto.response.DueResponse;
import com.firstgear.finance.entity.DailyCourseSummary;
import com.firstgear.finance.entity.DailySummary;
import com.firstgear.finance.repository.DailyCourseSummaryRepository;
import com.firstgear.finance.repository.DailySummaryRepository;
import com.firstgear.finance.repository.ExpenseRepository;
import com.firstgear.finance.repository.LearnerAccountRepository;
import com.firstgear.finance.repository.TeachingEntryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Owner's dashboard: single call, NO joins across tables.
 * Every card reads from its dedicated pre-aggregated table.
 */
@Service
@RequiredArgsConstructor
public class DashboardService {

    private final DailySummaryRepository dailySummaryRepository;
    private final DailyCourseSummaryRepository dailyCourseSummaryRepository;
    private final LearnerAccountRepository learnerAccountRepository;
    private final ExpenseRepository expenseRepository;
    private final TeachingEntryRepository teachingEntryRepository;
    private final FinanceAccessService accessService;

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(LocalDate fromParam, LocalDate toParam) {
        accessService.requireOwner();

        LocalDate today = FinanceConstants.todayIst();
        LocalDate from = fromParam != null ? fromParam : FinanceConstants.firstDayOfMonth(today);
        LocalDate to = toParam != null ? toParam : today;

        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate monthStart = FinanceConstants.firstDayOfMonth(today);

        DashboardResponse.PeriodMetrics selectedPeriod = aggregatePeriod(from, to);
        DashboardResponse.PeriodMetrics todayMetrics = aggregatePeriod(today, today);
        DashboardResponse.PeriodMetrics weekMetrics = aggregatePeriod(weekStart, today);
        DashboardResponse.PeriodMetrics monthMetrics = aggregatePeriod(monthStart, today);

        List<DailyCourseSummary> courseRows = dailyCourseSummaryRepository.findBySummaryOnBetween(from, to);
        List<DashboardResponse.CourseIncomeRow> incomeByCourse = aggregateByCourse(courseRows);
        List<DashboardResponse.TypeIncomeRow> incomeByType = aggregateByType(courseRows);

        BigDecimal totalDue = FinanceConstants.money(learnerAccountRepository.sumTotalDue());
        BigDecimal overdueAmount = FinanceConstants.money(learnerAccountRepository.sumOverdueAmount());
        List<DueResponse> topDues = learnerAccountRepository.findTopDues(PageRequest.of(0, 10));

        BigDecimal conversionRate = percentage(selectedPeriod.enquiriesConverted(), selectedPeriod.enquiries());
        BigDecimal firstTryPassRate = percentage(selectedPeriod.firstTestsPassed(), selectedPeriod.firstTestsTaken());

        List<DashboardResponse.VehicleCostRow> costByVehicle = expenseRepository
                .aggregateCostByVehicle(from, to)
                .stream()
                .map(row -> new DashboardResponse.VehicleCostRow(
                        row.getVehicle_code(),
                        FinanceConstants.money(row.getTotal_cost())
                ))
                .toList();

        List<DashboardResponse.InstructorHoursRow> instructorHours = teachingEntryRepository
                .aggregateHoursByInstructor(from, to)
                .stream()
                .map(row -> {
                    long totalMins = row.getTotal_minutes() == null ? 0L : row.getTotal_minutes();
                    BigDecimal hours = BigDecimal.valueOf(totalMins)
                            .divide(FinanceConstants.SIXTY, 2, RoundingMode.HALF_UP);
                    return new DashboardResponse.InstructorHoursRow(
                            row.getInstructor_id(),
                            row.getInstructor_name(),
                            row.getLessons_count() == null ? 0L : row.getLessons_count(),
                            totalMins,
                            hours,
                            FinanceConstants.money(row.getTotal_amount())
                    );
                })
                .toList();

        return new DashboardResponse(
                from,
                to,
                selectedPeriod,
                todayMetrics,
                weekMetrics,
                monthMetrics,
                incomeByCourse,
                incomeByType,
                totalDue,
                overdueAmount,
                topDues,
                conversionRate,
                firstTryPassRate,
                costByVehicle,
                instructorHours
        );
    }

    public DashboardResponse.PeriodMetrics aggregatePeriod(LocalDate from, LocalDate to) {
        List<DailySummary> rows = dailySummaryRepository.findBySummaryOnBetweenOrderBySummaryOnAsc(from, to);
        BigDecimal billedNet = FinanceConstants.ZERO;
        BigDecimal gstBilled = FinanceConstants.ZERO;
        BigDecimal govFees = FinanceConstants.ZERO;
        BigDecimal cash = FinanceConstants.ZERO;
        BigDecimal card = FinanceConstants.ZERO;
        BigDecimal upi = FinanceConstants.ZERO;
        BigDecimal refunds = FinanceConstants.ZERO;
        BigDecimal expenses = FinanceConstants.ZERO;
        int enquiries = 0;
        int converted = 0;
        int enrolments = 0;
        int lessonsCompleted = 0;
        int lessonsLateCancelled = 0;
        int lessonsNoShow = 0;
        int breakdowns = 0;
        int firstTestsTaken = 0;
        int firstTestsPassed = 0;

        for (DailySummary r : rows) {
            billedNet = billedNet.add(FinanceConstants.money(r.getBilledNet()));
            gstBilled = gstBilled.add(FinanceConstants.money(r.getGstBilled()));
            govFees = govFees.add(FinanceConstants.money(r.getGovernmentFeesBilled()));
            cash = cash.add(FinanceConstants.money(r.getReceivedCash()));
            card = card.add(FinanceConstants.money(r.getReceivedCard()));
            upi = upi.add(FinanceConstants.money(r.getReceivedUpi()));
            refunds = refunds.add(FinanceConstants.money(r.getRefunds()));
            expenses = expenses.add(FinanceConstants.money(r.getExpenses()));
            enquiries += r.getEnquiries();
            converted += r.getEnquiriesConverted();
            enrolments += r.getEnrolments();
            lessonsCompleted += r.getLessonsCompleted();
            lessonsLateCancelled += r.getLessonsLateCancelled();
            lessonsNoShow += r.getLessonsNoShow();
            breakdowns += r.getBreakdowns();
            firstTestsTaken += r.getFirstTestsTaken();
            firstTestsPassed += r.getFirstTestsPassed();
        }

        BigDecimal receivedTotal = cash.add(card).add(upi);
        BigDecimal netReceived = receivedTotal.subtract(refunds);

        return new DashboardResponse.PeriodMetrics(
                billedNet,
                gstBilled,
                govFees,
                cash,
                card,
                upi,
                receivedTotal,
                refunds,
                netReceived,
                expenses,
                enquiries,
                converted,
                enrolments,
                lessonsCompleted,
                lessonsLateCancelled,
                lessonsNoShow,
                breakdowns,
                firstTestsTaken,
                firstTestsPassed
        );
    }

    private List<DashboardResponse.CourseIncomeRow> aggregateByCourse(List<DailyCourseSummary> rows) {
        Map<String, DashboardResponse.CourseIncomeRow> map = new LinkedHashMap<>();
        for (DailyCourseSummary r : rows) {
            String key = r.getCourseCode();
            map.compute(key, (k, existing) -> {
                if (existing == null) {
                    return new DashboardResponse.CourseIncomeRow(
                            r.getCourseCode(),
                            r.getCourseName(),
                            r.getEnrolments(),
                            FinanceConstants.money(r.getBilledNet())
                    );
                }
                return new DashboardResponse.CourseIncomeRow(
                        existing.courseCode(),
                        existing.courseName(),
                        existing.enrolments() + r.getEnrolments(),
                        existing.billedNet().add(FinanceConstants.money(r.getBilledNet()))
                );
            });
        }
        return map.values().stream()
                .sorted(Comparator.comparing(DashboardResponse.CourseIncomeRow::billedNet).reversed())
                .toList();
    }

    private List<DashboardResponse.TypeIncomeRow> aggregateByType(List<DailyCourseSummary> rows) {
        Map<String, BigDecimal> map = new LinkedHashMap<>();
        for (DailyCourseSummary r : rows) {
            map.merge(r.getIncomeType().name(), FinanceConstants.money(r.getBilledNet()), BigDecimal::add);
        }
        return map.entrySet().stream()
                .map(e -> new DashboardResponse.TypeIncomeRow(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(DashboardResponse.TypeIncomeRow::billedNet).reversed())
                .toList();
    }

    private BigDecimal percentage(int numerator, int denominator) {
        if (denominator <= 0) {
            return FinanceConstants.ZERO;
        }
        return BigDecimal.valueOf(numerator)
                .multiply(FinanceConstants.HUNDRED)
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }
}
