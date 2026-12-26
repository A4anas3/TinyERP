package com.firstgear.finance.service;

import com.firstgear.finance.dto.response.DashboardResponse;
import com.firstgear.finance.dto.response.ReportResponse;
import com.firstgear.finance.entity.DailyCourseSummary;
import com.firstgear.finance.entity.DailySummary;
import com.firstgear.finance.entity.Expense;
import com.firstgear.finance.entity.LearnerAccount;
import com.firstgear.finance.entity.Payroll;
import com.firstgear.finance.entity.ReportType;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.repository.DailyCourseSummaryRepository;
import com.firstgear.finance.repository.DailySummaryRepository;
import com.firstgear.finance.repository.ExpenseRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.LearnerAccountRepository;
import com.firstgear.finance.repository.PayrollRepository;
import com.firstgear.finance.service.export.SimplePdfWriter;
import com.firstgear.finance.service.export.SimpleXlsxWriter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final DailySummaryRepository dailySummaryRepository;
    private final DailyCourseSummaryRepository dailyCourseSummaryRepository;
    private final InvoiceLineRepository invoiceLineRepository;
    private final ExpenseRepository expenseRepository;
    private final PayrollRepository payrollRepository;
    private final LearnerAccountRepository learnerAccountRepository;
    private final DashboardService dashboardService;
    private final FinanceAccessService accessService;
    private final SimplePdfWriter pdfWriter;
    private final SimpleXlsxWriter xlsxWriter;

    public ReportType parseReportType(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new FinanceBadRequestException("Report type is required");
        }
        String normalized = raw.trim().toUpperCase().replace('-', '_');
        return switch (normalized) {
            case "SUMMARY", "DAILY", "REVENUE" -> ReportType.SUMMARY;
            case "INCOME_BY_COURSE", "COURSE" -> ReportType.INCOME_BY_COURSE;
            case "INCOME_BY_TYPE", "TYPE" -> ReportType.INCOME_BY_TYPE;
            case "GST", "TAX" -> ReportType.GST;
            case "EXPENSES", "EXPENSE" -> ReportType.EXPENSES;
            case "VEHICLE_COST", "VEHICLE_COSTS" -> ReportType.VEHICLE_COST;
            case "PAYROLL", "SALARY" -> ReportType.PAYROLL;
            case "DUES", "RECEIVABLES" -> ReportType.DUES;
            default -> throw new FinanceBadRequestException("Unsupported report type: " + raw);
        };
    }

    @Transactional(readOnly = true)
    public ReportResponse buildReport(ReportType type, LocalDate from, LocalDate to, boolean ownerEndpoint) {
        if (ownerEndpoint) {
            accessService.requireOwner();
        }
        LocalDate effectiveFrom = from != null ? from : FinanceConstants.firstDayOfMonth(FinanceConstants.todayIst());
        LocalDate effectiveTo = to != null ? to : FinanceConstants.todayIst();
        if (effectiveTo.isBefore(effectiveFrom)) {
            throw new FinanceBadRequestException("to date cannot be before from date");
        }

        return switch (type) {
            case SUMMARY -> buildSummaryReport(effectiveFrom, effectiveTo);
            case INCOME_BY_COURSE -> buildIncomeByCourseReport(effectiveFrom, effectiveTo);
            case INCOME_BY_TYPE -> buildIncomeByTypeReport(effectiveFrom, effectiveTo);
            case GST -> buildGstReport(effectiveFrom, effectiveTo);
            case EXPENSES -> buildExpensesReport(effectiveFrom, effectiveTo);
            case VEHICLE_COST -> buildVehicleCostReport(effectiveFrom, effectiveTo);
            case PAYROLL -> buildPayrollReport(effectiveFrom, effectiveTo);
            case DUES -> buildDuesAggregateReport(effectiveFrom, effectiveTo);
        };
    }

    /**
     * Generates a shareable figures-only snapshot (STRICTLY NO learner names, phones, emails, or PII).
     */
    @Transactional(readOnly = true)
    public Map<String, Object> buildShareableSnapshot(ReportType type, LocalDate from, LocalDate to) {
        ReportResponse report = buildReport(type, from, to, true);
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("reportType", report.reportType());
        snapshot.put("periodFrom", report.periodFrom().toString());
        snapshot.put("periodTo", report.periodTo().toString());
        snapshot.put("generatedAt", report.generatedAt().toString());
        snapshot.put("summary", report.summary());

        // Omit row-level details for DUES/PAYROLL/EXPENSES if they could contain names
        if (type == ReportType.SUMMARY
                || type == ReportType.INCOME_BY_COURSE
                || type == ReportType.INCOME_BY_TYPE
                || type == ReportType.GST
                || type == ReportType.VEHICLE_COST) {
            snapshot.put("columns", report.columns());
            snapshot.put("rows", report.rows());
        }
        return snapshot;
    }

    public byte[] renderPdf(ReportResponse report) {
        return pdfWriter.generateReportPdf(report);
    }

    public byte[] renderXlsx(ReportResponse report) {
        return xlsxWriter.generateXlsx(report);
    }

    public byte[] renderCsv(ReportResponse report) {
        return xlsxWriter.generateCsv(report);
    }

    private ReportResponse buildSummaryReport(LocalDate from, LocalDate to) {
        DashboardResponse.PeriodMetrics m = dashboardService.aggregatePeriod(from, to);
        List<DailySummary> days = dailySummaryRepository.findBySummaryOnBetweenOrderBySummaryOnAsc(from, to);

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("billedNet", m.billedNet());
        summary.put("gstBilled", m.gstBilled());
        summary.put("governmentFeesBilled", m.governmentFeesBilled());
        summary.put("receivedCash", m.receivedCash());
        summary.put("receivedCard", m.receivedCard());
        summary.put("receivedUpi", m.receivedUpi());
        summary.put("receivedTotal", m.receivedTotal());
        summary.put("refunds", m.refunds());
        summary.put("netReceived", m.netReceived());
        summary.put("expenses", m.expenses());
        summary.put("enquiries", m.enquiries());
        summary.put("enquiriesConverted", m.enquiriesConverted());
        summary.put("conversionRatePercent", pct(m.enquiriesConverted(), m.enquiries()));
        summary.put("enrolments", m.enrolments());
        summary.put("breakdowns", m.breakdowns());
        summary.put("firstTestsTaken", m.firstTestsTaken());
        summary.put("firstTestsPassed", m.firstTestsPassed());
        summary.put("firstTryPassRatePercent", pct(m.firstTestsPassed(), m.firstTestsTaken()));

        List<String> cols = List.of("Date", "Billed Net", "GST Billed", "Govt Fees",
                "Cash In", "Card In", "UPI In", "Refunds", "Expenses", "Enrolments");
        List<List<String>> rows = new ArrayList<>();
        for (DailySummary d : days) {
            rows.add(List.of(
                    d.getSummaryOn().toString(),
                    d.getBilledNet().toPlainString(),
                    d.getGstBilled().toPlainString(),
                    d.getGovernmentFeesBilled().toPlainString(),
                    d.getReceivedCash().toPlainString(),
                    d.getReceivedCard().toPlainString(),
                    d.getReceivedUpi().toPlainString(),
                    d.getRefunds().toPlainString(),
                    d.getExpenses().toPlainString(),
                    String.valueOf(d.getEnrolments())
            ));
        }
        return new ReportResponse(ReportType.SUMMARY.name(), "Financial Summary Report", from, to, nowUtc(), summary, cols, rows);
    }

    private ReportResponse buildIncomeByCourseReport(LocalDate from, LocalDate to) {
        List<DailyCourseSummary> entries = dailyCourseSummaryRepository.findBySummaryOnBetween(from, to);
        Map<String, BigDecimal> billedByCourse = new LinkedHashMap<>();
        Map<String, Integer> enrolsByCourse = new LinkedHashMap<>();
        Map<String, String> nameByCourse = new LinkedHashMap<>();
        BigDecimal total = FinanceConstants.ZERO;

        for (DailyCourseSummary e : entries) {
            billedByCourse.merge(e.getCourseCode(), FinanceConstants.money(e.getBilledNet()), BigDecimal::add);
            enrolsByCourse.merge(e.getCourseCode(), e.getEnrolments(), Integer::sum);
            nameByCourse.putIfAbsent(e.getCourseCode(), e.getCourseName());
            total = total.add(FinanceConstants.money(e.getBilledNet()));
        }

        List<List<String>> rows = new ArrayList<>();
        for (String code : billedByCourse.keySet()) {
            rows.add(List.of(
                    code,
                    nameByCourse.getOrDefault(code, code),
                    String.valueOf(enrolsByCourse.getOrDefault(code, 0)),
                    billedByCourse.get(code).toPlainString()
            ));
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalBilledNet", total);
        return new ReportResponse(ReportType.INCOME_BY_COURSE.name(), "Income by Course", from, to, nowUtc(),
                summary, List.of("Course Code", "Course Name", "Enrolments", "Billed Net"), rows);
    }

    private ReportResponse buildIncomeByTypeReport(LocalDate from, LocalDate to) {
        List<DailyCourseSummary> entries = dailyCourseSummaryRepository.findBySummaryOnBetween(from, to);
        Map<String, BigDecimal> totals = new LinkedHashMap<>();
        BigDecimal grand = FinanceConstants.ZERO;
        for (DailyCourseSummary e : entries) {
            totals.merge(e.getIncomeType().name(), FinanceConstants.money(e.getBilledNet()), BigDecimal::add);
            grand = grand.add(FinanceConstants.money(e.getBilledNet()));
        }
        List<List<String>> rows = totals.entrySet().stream()
                .map(e -> List.of(e.getKey(), e.getValue().toPlainString()))
                .toList();
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalBilledNet", grand);
        return new ReportResponse(ReportType.INCOME_BY_TYPE.name(), "Income by Type", from, to, nowUtc(),
                summary, List.of("Income Type", "Billed Net"), rows);
    }

    private ReportResponse buildGstReport(LocalDate from, LocalDate to) {
        var rowsAgg = invoiceLineRepository.aggregateByIncomeTypeForGst(from, to);
        BigDecimal schoolTaxable = FinanceConstants.ZERO;
        BigDecimal totalCgst = FinanceConstants.ZERO;
        BigDecimal totalSgst = FinanceConstants.ZERO;
        BigDecimal totalGst = FinanceConstants.ZERO;
        BigDecimal govTotal = FinanceConstants.ZERO;

        List<List<String>> rows = new ArrayList<>();
        for (var r : rowsAgg) {
            BigDecimal tax = FinanceConstants.money(r.getTaxable_amount());
            BigDecimal cgst = FinanceConstants.money(r.getCgst_amount());
            BigDecimal sgst = FinanceConstants.money(r.getSgst_amount());
            BigDecimal gst = FinanceConstants.money(r.getGst_amount());
            BigDecimal lineTot = FinanceConstants.money(r.getLine_total());
            if ("GOVERNMENT_FEE".equals(r.getIncome_type())) {
                govTotal = govTotal.add(lineTot);
            } else {
                // M32: sum saved line-level CGST and SGST directly
                schoolTaxable = schoolTaxable.add(tax);
                totalCgst = totalCgst.add(cgst);
                totalSgst = totalSgst.add(sgst);
                totalGst = totalGst.add(gst);
            }
            rows.add(List.of(r.getIncome_type(), tax.toPlainString(), cgst.toPlainString(),
                    sgst.toPlainString(), gst.toPlainString(), lineTot.toPlainString()));
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("taxableSchoolIncome", schoolTaxable);
        summary.put("cgst", totalCgst);
        summary.put("sgst", totalSgst);
        summary.put("totalGst", totalGst);
        summary.put("governmentFeesExcludedFromGst", govTotal);
        return new ReportResponse(ReportType.GST.name(), "GST Summary Report", from, to, nowUtc(),
                summary, List.of("Income Type", "Taxable", "CGST", "SGST", "Total GST", "Line Total"), rows);
    }

    private ReportResponse buildExpensesReport(LocalDate from, LocalDate to) {
        List<Expense> expenses = expenseRepository.findBetween(from, to);
        BigDecimal total = FinanceConstants.ZERO;
        Map<String, BigDecimal> byCategory = new LinkedHashMap<>();
        List<List<String>> rows = new ArrayList<>();
        for (Expense e : expenses) {
            BigDecimal amt = FinanceConstants.money(e.getAmount());
            total = total.add(amt);
            byCategory.merge(e.getCategory().name(), amt, BigDecimal::add);
            rows.add(List.of(
                    e.getExpenseOn().toString(),
                    e.getCategory().name(),
                    e.getVehicleCode() == null ? "" : e.getVehicleCode(),
                    e.getDescription() == null ? "" : e.getDescription(),
                    amt.toPlainString()
            ));
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalExpenses", total);
        summary.put("byCategory", byCategory);
        return new ReportResponse(ReportType.EXPENSES.name(), "Expenses Report", from, to, nowUtc(),
                summary, List.of("Date", "Category", "Vehicle", "Description", "Amount"), rows);
    }

    private ReportResponse buildVehicleCostReport(LocalDate from, LocalDate to) {
        var agg = expenseRepository.aggregateCostByVehicle(from, to);
        BigDecimal total = FinanceConstants.ZERO;
        List<List<String>> rows = new ArrayList<>();
        for (var r : agg) {
            BigDecimal amt = FinanceConstants.money(r.getTotal_cost());
            total = total.add(amt);
            rows.add(List.of(r.getVehicle_code(), amt.toPlainString()));
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalVehicleCost", total);
        return new ReportResponse(ReportType.VEHICLE_COST.name(), "Vehicle Cost Report", from, to, nowUtc(),
                summary, List.of("Vehicle Code", "Total Cost"), rows);
    }

    private ReportResponse buildPayrollReport(LocalDate from, LocalDate to) {
        LocalDate fromMonth = FinanceConstants.firstDayOfMonth(from);
        LocalDate toMonth = FinanceConstants.firstDayOfMonth(to);
        List<Payroll> payrolls = payrollRepository.findByMonthBetweenOrderByMonthAscInstructorNameAsc(fromMonth, toMonth);
        BigDecimal totalGross = FinanceConstants.ZERO;
        BigDecimal totalNet = FinanceConstants.ZERO;
        List<List<String>> rows = new ArrayList<>();
        for (Payroll p : payrolls) {
            totalGross = totalGross.add(FinanceConstants.money(p.getGrossAmount()));
            totalNet = totalNet.add(FinanceConstants.money(p.getNetAmount()));
            rows.add(List.of(
                    p.getMonth().toString(),
                    p.getInstructorName() == null ? "" : p.getInstructorName(),
                    String.valueOf(p.getLessonsCount()),
                    String.valueOf(p.getTotalMinutes()),
                    p.getGrossAmount().toPlainString(),
                    p.getAdditionAmount().toPlainString(),
                    p.getDeductionAmount().toPlainString(),
                    p.getNetAmount().toPlainString(),
                    p.getStatus().name()
            ));
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalGross", totalGross);
        summary.put("totalNet", totalNet);
        summary.put("recordsCount", payrolls.size());
        return new ReportResponse(ReportType.PAYROLL.name(), "Payroll Summary Report", from, to, nowUtc(),
                summary, List.of("Month", "Instructor", "Lessons", "Minutes", "Gross", "Additions", "Deductions", "Net", "Status"), rows);
    }

    private ReportResponse buildDuesAggregateReport(LocalDate from, LocalDate to) {
        BigDecimal totalDue = FinanceConstants.money(learnerAccountRepository.sumTotalDue());
        BigDecimal overdue = FinanceConstants.money(learnerAccountRepository.sumOverdueAmount());
        List<LearnerAccount> dueAccounts = learnerAccountRepository.findAllWithPositiveDue();

        // M20: include learner names in the OWNER report; buildShareableSnapshot strips rows/columns for DUES
        List<List<String>> rows = new ArrayList<>();
        for (LearnerAccount a : dueAccounts) {
            rows.add(List.of(
                    a.getLearnerName() == null ? "" : a.getLearnerName(),
                    a.getLearnerPhone() == null ? "" : a.getLearnerPhone(),
                    a.getCourseName() == null ? "" : a.getCourseName(),
                    FinanceConstants.money(a.getTotalBilled()).toPlainString(),
                    FinanceConstants.money(a.getTotalPaid()).toPlainString(),
                    FinanceConstants.money(a.getTotalDue()).toPlainString(),
                    FinanceConstants.money(a.getOverdueAmount()).toPlainString(),
                    a.getNextDueOn() == null ? "" : a.getNextDueOn().toString()
            ));
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalDue", totalDue);
        summary.put("overdueAmount", overdue);
        summary.put("learnersWithDueCount", dueAccounts.size());
        return new ReportResponse(ReportType.DUES.name(), "Dues Report", from, to, nowUtc(),
                summary,
                List.of("Learner Name", "Phone", "Course", "Total Billed", "Total Paid", "Total Due", "Overdue", "Next Due"),
                rows);
    }

    private BigDecimal pct(int num, int den) {
        if (den <= 0) {
            return FinanceConstants.ZERO;
        }
        return BigDecimal.valueOf(num)
                .multiply(FinanceConstants.HUNDRED)
                .divide(BigDecimal.valueOf(den), 2, RoundingMode.HALF_UP);
    }

    private OffsetDateTime nowUtc() {
        return OffsetDateTime.now(ZoneOffset.UTC);
    }
}
