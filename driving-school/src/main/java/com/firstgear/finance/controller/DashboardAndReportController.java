package com.firstgear.finance.controller;

import com.firstgear.finance.dto.request.CreateReportShareRequest;
import com.firstgear.finance.dto.response.DashboardResponse;
import com.firstgear.finance.dto.response.ReportResponse;
import com.firstgear.finance.dto.response.ReportShareCreatedResponse;
import com.firstgear.finance.dto.response.ReportShareSummaryResponse;
import com.firstgear.finance.dto.response.SharedReportResponse;
import com.firstgear.finance.entity.ReportType;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.service.DashboardService;
import com.firstgear.finance.service.FinanceAccessService;
import com.firstgear.finance.service.ReportService;
import com.firstgear.finance.service.ReportShareService;
import com.firstgear.finance.service.SummaryReconciliationService;
import com.firstgear.shared.dto.response.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class DashboardAndReportController {

    private static final MediaType XLSX_MEDIA_TYPE = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    private final DashboardService dashboardService;
    private final ReportService reportService;
    private final ReportShareService reportShareService;
    private final SummaryReconciliationService reconciliationService;
    private final FinanceAccessService accessService;

    @GetMapping("/dashboard")
    public DashboardResponse getDashboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return dashboardService.getDashboard(from, to);
    }

    @GetMapping("/reports/{type}")
    public ResponseEntity<?> getReport(
            @PathVariable String type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false, defaultValue = "json") String format
    ) {
        ReportType reportType = reportService.parseReportType(type);
        ReportResponse report = reportService.buildReport(reportType, from, to, true);
        String fmt = format == null ? "json" : format.trim().toLowerCase();
        String baseName = reportType.name().toLowerCase() + "-" + report.periodFrom() + "-to-" + report.periodTo();

        return switch (fmt) {
            case "pdf" -> {
                byte[] bytes = reportService.renderPdf(report);
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_PDF);
                headers.setContentDisposition(ContentDisposition.attachment().filename(baseName + ".pdf").build());
                yield ResponseEntity.ok().headers(headers).body(bytes);
            }
            case "xlsx", "excel" -> {
                byte[] bytes = reportService.renderXlsx(report);
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(XLSX_MEDIA_TYPE);
                headers.setContentDisposition(ContentDisposition.attachment().filename(baseName + ".xlsx").build());
                yield ResponseEntity.ok().headers(headers).body(bytes);
            }
            case "csv" -> {
                byte[] bytes = reportService.renderCsv(report);
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.parseMediaType("text/csv"));
                headers.setContentDisposition(ContentDisposition.attachment().filename(baseName + ".csv").build());
                yield ResponseEntity.ok().headers(headers).body(bytes);
            }
            default -> ResponseEntity.ok(report);
        };
    }

    @PostMapping("/reports/reconcile")
    public Map<String, Object> reconcileSummaries(
            @RequestParam(defaultValue = "35") int days
    ) {
        accessService.requireOwner();
        if (days < 1 || days > 3660) {
            throw new FinanceBadRequestException("days must be between 1 and 3660");
        }
        int correctedDays = reconciliationService.reconcileLastNDays(days);
        return Map.of("days", days, "correctedDays", correctedDays);
    }

    @GetMapping("/report-shares")
    public PageResponse<ReportShareSummaryResponse> listReportShares(
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return reportShareService.listShares(pageable);
    }

    @PostMapping("/report-shares")
    public ResponseEntity<ReportShareCreatedResponse> createReportShare(
            @Valid @RequestBody CreateReportShareRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(reportShareService.createShare(request));
    }

    @DeleteMapping("/report-shares/{id}")
    public ResponseEntity<Void> revokeReportShare(@PathVariable UUID id) {
        reportShareService.revokeShare(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * Public read-only endpoint — NO login required.
     * Foundation SecurityConfig must permit GET /api/v1/shared-reports/**.
     */
    @GetMapping("/shared-reports/{token}")
    public SharedReportResponse viewSharedReport(@PathVariable String token) {
        return reportShareService.viewSharedReport(token);
    }
}
