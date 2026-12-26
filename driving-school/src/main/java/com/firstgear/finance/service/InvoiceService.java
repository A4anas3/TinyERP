package com.firstgear.finance.service;

import com.firstgear.finance.dto.request.CancelInvoiceRequest;
import com.firstgear.finance.dto.request.SetInstalmentsRequest;
import com.firstgear.finance.dto.response.InvoiceDetailResponse;
import com.firstgear.finance.dto.response.InvoiceSummaryResponse;
import com.firstgear.finance.entity.IncomeType;
import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import com.firstgear.finance.entity.Invoice;
import com.firstgear.finance.entity.InvoiceLine;
import com.firstgear.finance.entity.InvoiceStatus;
import com.firstgear.finance.entity.LearnerAccount;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.InvoiceMapper;
import com.firstgear.finance.repository.InstalmentRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.service.export.SimplePdfWriter;
import com.firstgear.shared.dto.PageResponse;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.GovernmentFeeAdded;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;
    private final InvoiceLineRepository invoiceLineRepository;
    private final InstalmentRepository instalmentRepository;
    private final InvoiceMapper invoiceMapper;
    private final GstCalculationService gstCalculationService;
    private final NumberSeriesService numberSeriesService;
    private final CommonIntegrationService commonIntegrationService;
    private final LearnerAccountService learnerAccountService;
    private final SummaryService summaryService;
    private final FinanceAccessService accessService;
    private final SimplePdfWriter pdfWriter;

    @Transactional(readOnly = true)
    public PageResponse<InvoiceSummaryResponse> listInvoices(
            InvoiceStatus status,
            UUID learnerId,
            LocalDate from,
            LocalDate to,
            String query,
            Pageable pageable
    ) {
        UUID effectiveLearnerId = learnerId;
        if (accessService.isLearner()) {
            effectiveLearnerId = learnerAccountService.resolveAuthorizedLearnerIdOrNull();
        } else if (accessService.isParent()) {
            if (learnerId == null) {
                throw new FinanceBadRequestException("learnerId is required for PARENT role");
            }
            learnerAccountService.verifyCanViewLearner(learnerId);
            effectiveLearnerId = learnerId;
        } else {
            accessService.requireStaffOrOwner();
        }

        String pattern = (query == null || query.isBlank()) ? "%" : "%" + query.trim().toLowerCase() + "%";
        Page<InvoiceSummaryResponse> page = invoiceRepository.searchSummaries(
                status, effectiveLearnerId, from, to, pattern, pageable
        );
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public InvoiceDetailResponse getInvoice(UUID id) {
        Invoice invoice = invoiceRepository.findById(id)
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + id));
        learnerAccountService.verifyCanViewLearner(invoice.getLearnerId());
        List<InvoiceLine> lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(id);
        List<Instalment> instalments = instalmentRepository.findByInvoiceIdOrderByInstalmentNoAsc(id);
        return invoiceMapper.toDetail(invoice, lines, instalments);
    }

    @Transactional(readOnly = true)
    public byte[] renderInvoicePdf(UUID id) {
        InvoiceDetailResponse detail = getInvoice(id);
        return pdfWriter.generateInvoicePdf(detail);
    }

    /**
     * Handles EnrolmentActivated: creates and issues the GST invoice, splits LICENCE_SERVICE
     * if > 0, subtracts discount from COURSE_FEE, creates two 50/50 instalments (On joining / Before test),
     * opens/updates learner_account, updates daily summaries, and publishes LearnerBalanceChanged.
     */
    @Transactional
    public InvoiceDetailResponse createForEnrolment(EnrolmentActivated event) {
        String sourceRef = "ENROLMENT:" + event.enrolmentId();
        var existing = invoiceRepository.findBySourceRef(sourceRef);
        if (existing.isPresent()) {
            log.info("Skipping duplicate EnrolmentActivated invoice creation for {}", sourceRef);
            Invoice inv = existing.get();
            return invoiceMapper.toDetail(
                    inv,
                    invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(inv.getId()),
                    instalmentRepository.findByInvoiceIdOrderByInstalmentNoAsc(inv.getId())
            );
        }

        LocalDate issuedOn = FinanceConstants.todayIst();
        CommonIntegrationService.SchoolDetails school = commonIntegrationService.getSchoolDetails();
        CommonIntegrationService.GstSettings gst = commonIntegrationService.getGstSettings();

        String invoiceNo = numberSeriesService.nextInvoiceNo(issuedOn);

        BigDecimal listPrice = FinanceConstants.money(event.listPrice());
        BigDecimal discount = FinanceConstants.money(event.discountAmount());
        BigDecimal licenceServiceAmount = FinanceConstants.money(event.licenceServiceAmount());
        BigDecimal agreedPrice = event.agreedPrice() != null
                ? FinanceConstants.money(event.agreedPrice())
                : FinanceConstants.money(listPrice.subtract(discount));

        BigDecimal courseFeeAmount;
        if (licenceServiceAmount.signum() > 0) {
            courseFeeAmount = agreedPrice.subtract(licenceServiceAmount);
            if (courseFeeAmount.signum() < 0) {
                courseFeeAmount = FinanceConstants.ZERO;
            }
        } else {
            courseFeeAmount = agreedPrice;
        }

        boolean isRefresher = event.courseCode() != null
                && event.courseCode().equalsIgnoreCase("REFRESHER");
        IncomeType primaryIncomeType = isRefresher ? IncomeType.REFRESHER : IncomeType.COURSE_FEE;

        List<LineSpec> lineSpecs = new ArrayList<>();
        if (courseFeeAmount.signum() > 0 || licenceServiceAmount.signum() == 0) {
            String desc = discount.signum() > 0
                    ? event.courseName() + " (after discount of Rs. " + discount.toPlainString() + ")"
                    : event.courseName();
            lineSpecs.add(new LineSpec(primaryIncomeType, desc, 1, courseFeeAmount, false, null));
        }
        if (licenceServiceAmount.signum() > 0) {
            lineSpecs.add(new LineSpec(
                    IncomeType.LICENCE_SERVICE,
                    "Licence Assistance Service - " + event.courseName(),
                    1,
                    licenceServiceAmount,
                    false,
                    null
            ));
        }

        Invoice invoice = createAndIssueInvoice(
                invoiceNo,
                sourceRef,
                issuedOn,
                event.learnerId(),
                event.learnerName(),
                event.learnerPhone(),
                event.learnerEmail(),
                event.learnerAddress(),
                event.enrolmentId(),
                event.courseCode(),
                event.courseName(),
                school,
                gst,
                lineSpecs,
                true,
                event.parentEmail(),
                event.parentCanView()
        );

        // Create default 2 instalments: 50% On joining, 50% Before test
        BigDecimal half1 = invoice.getGrandTotal()
                .divide(FinanceConstants.TWO, 2, RoundingMode.HALF_UP);
        BigDecimal half2 = invoice.getGrandTotal().subtract(half1).setScale(2, RoundingMode.HALF_UP);

        List<Instalment> instalments = new ArrayList<>();
        instalments.add(Instalment.builder()
                .invoiceId(invoice.getId())
                .invoiceNo(invoice.getInvoiceNo())
                .learnerId(invoice.getLearnerId())
                .learnerName(invoice.getLearnerName())
                .learnerPhone(invoice.getLearnerPhone())
                .courseName(invoice.getCourseName())
                .instalmentNo(1)
                .label("On joining")
                .dueOn(issuedOn)
                .dueBeforeTest(Boolean.FALSE)
                .amount(half1)
                .paidAmount(FinanceConstants.ZERO)
                .status(InstalmentStatus.PENDING)
                .build());
        if (half2.signum() > 0) {
            instalments.add(Instalment.builder()
                    .invoiceId(invoice.getId())
                    .invoiceNo(invoice.getInvoiceNo())
                    .learnerId(invoice.getLearnerId())
                    .learnerName(invoice.getLearnerName())
                    .learnerPhone(invoice.getLearnerPhone())
                    .courseName(invoice.getCourseName())
                    .instalmentNo(2)
                    .label("Before test")
                    .dueOn(null)
                    .dueBeforeTest(Boolean.TRUE)
                    .amount(half2)
                    .paidAmount(FinanceConstants.ZERO)
                    .status(InstalmentStatus.PENDING)
                    .build());
        }
        instalmentRepository.saveAll(instalments);

        List<InvoiceLine> lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(invoice.getId());
        return invoiceMapper.toDetail(invoice, lines, instalments);
    }

    /**
     * Creates a separate GST bill for a chargeable extra/late-cancelled/no-show lesson.
     */
    @Transactional
    public Invoice createForExtraLesson(
            UUID lessonId,
            String lessonNo,
            LocalDate lessonDate,
            UUID learnerId,
            String learnerName,
            String learnerPhone,
            String learnerEmail,
            String courseCode,
            String courseName,
            BigDecimal chargeAmount,
            String reasonDescription
    ) {
        String sourceRef = "LESSON:" + lessonId;
        var existing = invoiceRepository.findBySourceRef(sourceRef);
        if (existing.isPresent()) {
            log.info("Skipping duplicate extra-lesson invoice for {}", sourceRef);
            return existing.get();
        }

        LocalDate issuedOn = lessonDate != null ? lessonDate : FinanceConstants.todayIst();
        CommonIntegrationService.SchoolDetails school = commonIntegrationService.getSchoolDetails();
        CommonIntegrationService.GstSettings gst = commonIntegrationService.getGstSettings();
        String invoiceNo = numberSeriesService.nextInvoiceNo(issuedOn);

        String desc = (reasonDescription == null || reasonDescription.isBlank())
                ? "Extra lesson " + lessonNo
                : reasonDescription + " (" + lessonNo + ")";

        Invoice invoice = createAndIssueInvoice(
                invoiceNo,
                sourceRef,
                issuedOn,
                learnerId,
                learnerName,
                learnerPhone,
                learnerEmail,
                null,
                null,
                courseCode,
                courseName,
                school,
                gst,
                List.of(new LineSpec(IncomeType.EXTRA_LESSON, desc, 1, FinanceConstants.money(chargeAmount), false, lessonId)),
                false,
                null,
                null
        );

        Instalment inst = Instalment.builder()
                .invoiceId(invoice.getId())
                .invoiceNo(invoice.getInvoiceNo())
                .learnerId(invoice.getLearnerId())
                .learnerName(invoice.getLearnerName())
                .learnerPhone(invoice.getLearnerPhone())
                .courseName(invoice.getCourseName())
                .instalmentNo(1)
                .label(desc)
                .dueOn(issuedOn)
                .dueBeforeTest(Boolean.FALSE)
                .amount(invoice.getGrandTotal())
                .paidAmount(FinanceConstants.ZERO)
                .status(InstalmentStatus.PENDING)
                .build();
        instalmentRepository.save(inst);
        return invoice;
    }

    /**
     * Handles GovernmentFeeAdded: creates a separate non-GST GOVERNMENT_FEE bill.
     * Never counted as school income or taxable turnover.
     */
    @Transactional
    public Invoice createForGovernmentFee(GovernmentFeeAdded event) {
        String sourceRef = "GOV_FEE:" + event.feeRefId();
        var existing = invoiceRepository.findBySourceRef(sourceRef);
        if (existing.isPresent()) {
            log.info("Skipping duplicate GovernmentFeeAdded invoice for {}", sourceRef);
            return existing.get();
        }

        LocalDate issuedOn = event.paidOn() != null ? event.paidOn() : FinanceConstants.todayIst();
        CommonIntegrationService.SchoolDetails school = commonIntegrationService.getSchoolDetails();
        CommonIntegrationService.GstSettings gst = commonIntegrationService.getGstSettings();
        String invoiceNo = numberSeriesService.nextInvoiceNo(issuedOn);

        BigDecimal feeAmount = FinanceConstants.money(event.amount());
        String desc = (event.description() == null || event.description().isBlank())
                ? "Government RTO Fee"
                : event.description();

        Invoice invoice = createAndIssueInvoice(
                invoiceNo,
                sourceRef,
                issuedOn,
                event.learnerId(),
                event.learnerName(),
                event.learnerPhone(),
                event.learnerEmail(),
                null,
                null,
                event.courseCode(),
                event.courseName(),
                school,
                gst,
                List.of(new LineSpec(IncomeType.GOVERNMENT_FEE, desc, 1, feeAmount, true, null)),
                false,
                null,
                null
        );

        Instalment inst = Instalment.builder()
                .invoiceId(invoice.getId())
                .invoiceNo(invoice.getInvoiceNo())
                .learnerId(invoice.getLearnerId())
                .learnerName(invoice.getLearnerName())
                .learnerPhone(invoice.getLearnerPhone())
                .courseName(invoice.getCourseName())
                .instalmentNo(1)
                .label(desc)
                .dueOn(issuedOn)
                .dueBeforeTest(Boolean.FALSE)
                .amount(invoice.getGrandTotal())
                .paidAmount(FinanceConstants.ZERO)
                .status(InstalmentStatus.PENDING)
                .build();
        instalmentRepository.save(inst);
        return invoice;
    }

    /**
     * Cancels an issued bill (OWNER only). Refuses if any net paid amount remains.
     * Refunds must be recorded first.
     */
    @Transactional
    public InvoiceDetailResponse cancelInvoice(UUID id, CancelInvoiceRequest request) {
        accessService.requireOwner();
        Invoice invoice = invoiceRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + id));

        if (!Objects.equals(invoice.getVersion(), request.version())) {
            throw new FinanceConflictException("OPTIMISTIC_LOCK", "Invoice was modified by another user. Please refresh.");
        }
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new FinanceConflictException("ALREADY_CANCELLED", "Invoice is already cancelled.");
        }
        if (invoice.getPaidAmount().signum() > 0) {
            throw new FinanceConflictException(
                    "HAS_PAYMENTS",
                    "Cannot cancel an invoice with recorded payments. Refund all payments first."
            );
        }

        invoice.setStatus(InvoiceStatus.CANCELLED);
        invoice.setCancelReason(request.reason().trim());
        invoice.setDueAmount(FinanceConstants.ZERO);
        invoice = invoiceRepository.saveAndFlush(invoice);

        invoiceLineRepository.updateStatusByInvoiceId(invoice.getId(), InvoiceStatus.CANCELLED);
        instalmentRepository.cancelAllByInvoiceId(invoice.getId());

        if (invoice.getIssuedOn() != null) {
            boolean isEnrolment = invoice.getSourceRef().startsWith("ENROLMENT:");
            BigDecimal gstTotal = invoice.getCgstAmount().add(invoice.getSgstAmount());
            summaryService.recordInvoiceCancelled(
                    invoice.getIssuedOn(),
                    isEnrolment,
                    invoice.getTaxableAmount(),
                    gstTotal,
                    invoice.getGovernmentFeeTotal()
            );

            List<InvoiceLine> lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(invoice.getId());
            for (InvoiceLine line : lines) {
                if (line.getIncomeType() != IncomeType.GOVERNMENT_FEE) {
                    int enrolmentDelta = (isEnrolment && line.getIncomeType() == IncomeType.COURSE_FEE) ? -1 : 0;
                    summaryService.recordCourseIncomeDelta(
                            invoice.getIssuedOn(),
                            line.getCourseCode(),
                            line.getCourseName(),
                            line.getIncomeType(),
                            enrolmentDelta,
                            line.getTaxableAmount().negate()
                    );
                }
            }
        }

        learnerAccountService.refreshBalancesAndPublish(invoice.getLearnerId(), null);

        List<InvoiceLine> lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(invoice.getId());
        List<Instalment> instalments = instalmentRepository.findByInvoiceIdOrderByInstalmentNoAsc(invoice.getId());
        return invoiceMapper.toDetail(invoice, lines, instalments);
    }

    /**
     * Replaces instalment schedule before any payment is made on the invoice.
     */
    @Transactional
    public InvoiceDetailResponse setInstalments(UUID id, SetInstalmentsRequest request) {
        accessService.requireStaffOrOwner();
        Invoice invoice = invoiceRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + id));

        if (!Objects.equals(invoice.getVersion(), request.version())) {
            throw new FinanceConflictException("OPTIMISTIC_LOCK", "Invoice was modified by another user. Please refresh.");
        }
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new FinanceConflictException("INVOICE_CANCELLED", "Cannot edit instalments on a cancelled invoice.");
        }
        if (invoice.getPaidAmount().signum() > 0) {
            throw new FinanceConflictException(
                    "PAYMENT_EXISTS",
                    "Instalments cannot be changed after a payment has been recorded."
            );
        }

        BigDecimal sum = request.instalments().stream()
                .map(item -> FinanceConstants.money(item.amount()))
                .reduce(FinanceConstants.ZERO, BigDecimal::add);

        if (sum.compareTo(invoice.getGrandTotal()) != 0) {
            throw new FinanceBadRequestException(
                    "Instalment amounts (" + sum.toPlainString()
                            + ") must equal invoice grand total (" + invoice.getGrandTotal().toPlainString() + ")."
            );
        }

        instalmentRepository.deleteByInvoiceId(invoice.getId());
        instalmentRepository.flush();

        List<Instalment> created = new ArrayList<>();
        int index = 1;
        for (SetInstalmentsRequest.InstalmentItemRequest item : request.instalments()) {
            created.add(Instalment.builder()
                    .invoiceId(invoice.getId())
                    .invoiceNo(invoice.getInvoiceNo())
                    .learnerId(invoice.getLearnerId())
                    .learnerName(invoice.getLearnerName())
                    .learnerPhone(invoice.getLearnerPhone())
                    .courseName(invoice.getCourseName())
                    .instalmentNo(index++)
                    .label(item.label().trim())
                    .dueOn(item.dueOn())
                    .dueBeforeTest(item.dueBeforeTest())
                    .amount(FinanceConstants.money(item.amount()))
                    .paidAmount(FinanceConstants.ZERO)
                    .status(InstalmentStatus.PENDING)
                    .build());
        }
        created = instalmentRepository.saveAll(created);

        learnerAccountService.refreshBalancesAndPublish(invoice.getLearnerId(), null);
        List<InvoiceLine> lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(invoice.getId());
        return invoiceMapper.toDetail(invoice, lines, created);
    }

    private Invoice createAndIssueInvoice(
            String invoiceNo,
            String sourceRef,
            LocalDate issuedOn,
            UUID learnerId,
            String learnerName,
            String learnerPhone,
            String learnerEmail,
            String learnerAddress,
            UUID enrolmentId,
            String courseCode,
            String courseName,
            CommonIntegrationService.SchoolDetails school,
            CommonIntegrationService.GstSettings gst,
            List<LineSpec> lineSpecs,
            boolean isEnrolment,
            String parentEmail,
            Boolean parentCanView
    ) {
        BigDecimal totalTaxable = FinanceConstants.ZERO;
        BigDecimal totalCgst = FinanceConstants.ZERO;
        BigDecimal totalSgst = FinanceConstants.ZERO;
        BigDecimal totalSchoolFee = FinanceConstants.ZERO;
        BigDecimal totalGovFee = FinanceConstants.ZERO;

        List<InvoiceLine> pendingLines = new ArrayList<>();
        for (LineSpec spec : lineSpecs) {
            GstCalculationService.TaxBreakdown tax = spec.governmentFee()
                    ? gstCalculationService.calculateGovernmentFeeLine(spec.amount())
                    : gstCalculationService.calculateTaxableLine(
                            spec.amount(),
                            gst.ratePercent(),
                            gst.priceIncludesGst()
                    );

            if (spec.governmentFee()) {
                totalGovFee = totalGovFee.add(tax.lineTotal());
            } else {
                totalTaxable = totalTaxable.add(tax.taxableAmount());
                totalCgst = totalCgst.add(tax.cgstAmount());
                totalSgst = totalSgst.add(tax.sgstAmount());
                totalSchoolFee = totalSchoolFee.add(tax.lineTotal());
            }

            pendingLines.add(InvoiceLine.builder()
                    .invoiceNo(invoiceNo)
                    .issuedOn(issuedOn)
                    .invoiceStatus(InvoiceStatus.ISSUED)
                    .learnerId(learnerId)
                    .courseCode(courseCode)
                    .courseName(courseName)
                    .incomeType(spec.incomeType())
                    .description(spec.description())
                    .taxCode(spec.governmentFee() ? null : FinanceConstants.DEFAULT_TRAINING_SAC)
                    .quantity(spec.quantity())
                    .unitPrice(spec.amount())
                    .taxableAmount(tax.taxableAmount())
                    .gstRatePercent(tax.gstRatePercent())
                    .gstAmount(tax.gstAmount())
                    .lineTotal(tax.lineTotal())
                    .lessonId(spec.lessonId())
                    .build());
        }

        BigDecimal grandTotal = totalSchoolFee.add(totalGovFee).setScale(2, RoundingMode.HALF_UP);
        Invoice invoice = Invoice.builder()
                .invoiceNo(invoiceNo)
                .learnerId(learnerId)
                .learnerName(learnerName)
                .learnerPhone(learnerPhone)
                .learnerEmail(learnerEmail)
                .learnerAddress(learnerAddress)
                .enrolmentId(enrolmentId)
                .courseCode(courseCode)
                .courseName(courseName)
                .schoolName(school.name())
                .schoolAddress(school.address())
                .schoolGstin(school.gstin())
                .issuedOn(issuedOn)
                .taxableAmount(totalTaxable)
                .cgstAmount(totalCgst)
                .sgstAmount(totalSgst)
                .schoolFeeTotal(totalSchoolFee)
                .governmentFeeTotal(totalGovFee)
                .grandTotal(grandTotal)
                .paidAmount(FinanceConstants.ZERO)
                .dueAmount(grandTotal)
                .status(InvoiceStatus.ISSUED)
                .sourceRef(sourceRef)
                .build();
        invoice.setCreatedByEmail(currentEmailSafe());
        invoice = invoiceRepository.saveAndFlush(invoice);

        for (InvoiceLine line : pendingLines) {
            line.setInvoiceId(invoice.getId());
            line.setCreatedByEmail(invoice.getCreatedByEmail());
        }
        invoiceLineRepository.saveAll(pendingLines);

        // Update atomic daily summaries
        summaryService.recordInvoiceIssued(
                issuedOn,
                isEnrolment,
                totalTaxable,
                totalCgst.add(totalSgst),
                totalGovFee
        );
        for (InvoiceLine line : pendingLines) {
            if (line.getIncomeType() != IncomeType.GOVERNMENT_FEE) {
                int enrolDelta = (isEnrolment && line.getIncomeType() == IncomeType.COURSE_FEE) ? 1 : 0;
                summaryService.recordCourseIncomeDelta(
                        issuedOn,
                        courseCode,
                        courseName,
                        line.getIncomeType(),
                        enrolDelta,
                        line.getTaxableAmount()
                );
            }
        }

        // Open / update learner account and publish LearnerBalanceChanged
        learnerAccountService.getOrCreateForUpdate(
                learnerId,
                learnerName,
                learnerPhone,
                learnerEmail,
                parentEmail,
                parentCanView,
                isEnrolment ? courseName : null
        );
        learnerAccountService.refreshBalancesAndPublish(learnerId, null);

        return invoice;
    }

    private String currentEmailSafe() {
        try {
            String email = accessService.emailLower();
            return email.isBlank() ? "system" : email;
        } catch (Exception ex) {
            return "system";
        }
    }

    private record LineSpec(
            IncomeType incomeType,
            String description,
            int quantity,
            BigDecimal amount,
            boolean governmentFee,
            UUID lessonId
    ) {}
}
