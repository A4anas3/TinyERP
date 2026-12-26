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
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.InvoiceMapper;
import com.firstgear.finance.repository.InstalmentRepository;
import com.firstgear.finance.repository.InvoiceLineRepository;
import com.firstgear.finance.repository.InvoiceRepository;
import com.firstgear.finance.service.export.SimplePdfWriter;
import com.firstgear.shared.dto.response.PageResponse;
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

        // L38: escape %, _, and \ in search query
        String pattern = FinanceConstants.likePattern(query);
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
     * if > 0, takes discount from course fee first then licence service (M3), creates two 50/50
     * instalments (or marks PAID immediately if ₹0, M30), updates learner_account & summaries.
     */
    @Transactional
    public InvoiceDetailResponse createForEnrolment(EnrolmentActivated event) {
        String sourceRef = "ENROLMENT:" + event.enrolmentId();
        var existing = invoiceRepository.findActiveBySourceRef(sourceRef);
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
        if (agreedPrice.signum() < 0) {
            agreedPrice = FinanceConstants.ZERO;
        }

        // M3: deduct discount from the course part first; remainder comes off licence service.
        // Sum of courseFeeAmount + effectiveLicenceAmount ALWAYS equals agreedPrice.
        BigDecimal courseFeeAmount;
        BigDecimal effectiveLicenceAmount = licenceServiceAmount;
        if (licenceServiceAmount.signum() > 0) {
            if (agreedPrice.compareTo(licenceServiceAmount) >= 0) {
                courseFeeAmount = agreedPrice.subtract(licenceServiceAmount);
            } else {
                courseFeeAmount = FinanceConstants.ZERO;
                effectiveLicenceAmount = agreedPrice;
            }
        } else {
            courseFeeAmount = agreedPrice;
        }

        boolean isRefresher = event.courseCode() != null
                && event.courseCode().equalsIgnoreCase("REFRESHER");
        IncomeType primaryIncomeType = isRefresher ? IncomeType.REFRESHER : IncomeType.COURSE_FEE;

        List<LineSpec> lineSpecs = new ArrayList<>();
        if (courseFeeAmount.signum() > 0 || effectiveLicenceAmount.signum() == 0) {
            String desc = discount.signum() > 0
                    ? event.courseName() + " (after discount of Rs. " + discount.toPlainString() + ")"
                    : event.courseName();
            lineSpecs.add(new LineSpec(primaryIncomeType, desc, 1, courseFeeAmount, false, null));
        }
        if (effectiveLicenceAmount.signum() > 0) {
            String licDesc = "Licence Assistance Service - " + event.courseName();
            if (effectiveLicenceAmount.compareTo(licenceServiceAmount) < 0) {
                BigDecimal licDiscount = licenceServiceAmount.subtract(effectiveLicenceAmount);
                licDesc = licDesc + " (after remaining discount of Rs. " + licDiscount.toPlainString() + ")";
            }
            lineSpecs.add(new LineSpec(
                    IncomeType.LICENCE_SERVICE,
                    licDesc,
                    1,
                    effectiveLicenceAmount,
                    false,
                    null
            ));
        }

        Invoice invoice = createAndIssueInvoice(
                invoiceNo,
                sourceRef,
                null,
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

        List<Instalment> instalments = createDefaultEnrolmentInstalments(invoice, issuedOn);
        List<InvoiceLine> lines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(invoice.getId());
        return invoiceMapper.toDetail(invoice, lines, instalments);
    }

    /**
     * Creates a separate GST bill for a chargeable extra/late-cancelled/no-show lesson.
     * M27: bill date = today (IST); lesson date is included in the line description.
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
        var existing = invoiceRepository.findActiveBySourceRef(sourceRef);
        if (existing.isPresent()) {
            log.info("Skipping duplicate extra-lesson invoice for {}", sourceRef);
            return existing.get();
        }

        LocalDate issuedOn = FinanceConstants.todayIst();
        CommonIntegrationService.SchoolDetails school = commonIntegrationService.getSchoolDetails();
        CommonIntegrationService.GstSettings gst = commonIntegrationService.getGstSettings();
        String invoiceNo = numberSeriesService.nextInvoiceNo(issuedOn);

        String baseDesc = (reasonDescription == null || reasonDescription.isBlank())
                ? "Extra lesson " + lessonNo
                : reasonDescription + " (" + lessonNo + ")";
        String desc = lessonDate != null ? baseDesc + " on " + lessonDate : baseDesc;

        Invoice invoice = createAndIssueInvoice(
                invoiceNo,
                sourceRef,
                null,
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

        createSingleInstalment(invoice, desc, issuedOn);
        return invoice;
    }

    /**
     * Handles GovernmentFeeAdded: creates a separate non-GST GOVERNMENT_FEE bill.
     * Never counted as school income or taxable turnover.
     * M27: bill date = today (IST); payment date is included in the line description when present.
     */
    @Transactional
    public Invoice createForGovernmentFee(GovernmentFeeAdded event) {
        String sourceRef = event.sourceRef();
        var existing = invoiceRepository.findActiveBySourceRef(sourceRef);
        if (existing.isPresent()) {
            log.info("Skipping duplicate GovernmentFeeAdded invoice for {}", sourceRef);
            return existing.get();
        }

        LocalDate issuedOn = FinanceConstants.todayIst();
        CommonIntegrationService.SchoolDetails school = commonIntegrationService.getSchoolDetails();
        CommonIntegrationService.GstSettings gst = commonIntegrationService.getGstSettings();
        String invoiceNo = numberSeriesService.nextInvoiceNo(issuedOn);

        BigDecimal feeAmount = FinanceConstants.money(event.amount());
        String baseDesc = (event.description() == null || event.description().isBlank())
                ? "Government RTO Fee"
                : event.description();
        String desc = event.paidOn() != null ? baseDesc + " (paid on " + event.paidOn() + ")" : baseDesc;

        Invoice invoice = createAndIssueInvoice(
                invoiceNo,
                sourceRef,
                null,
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

        createSingleInstalment(invoice, desc, issuedOn);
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
        instalmentRepository.cancelAllOpenByInvoiceId(invoice.getId());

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
                    int enrolmentDelta = (isEnrolment && isEnrolmentIncomeType(line.getIncomeType())) ? -1 : 0;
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
     * Reissues a cancelled invoice with a new invoice number, linking replaces_invoice_id to the old one (M4 / DB4).
     * OWNER only.
     */
    @Transactional
    public InvoiceDetailResponse reissueInvoice(UUID cancelledInvoiceId) {
        accessService.requireOwner();
        Invoice oldInvoice = invoiceRepository.findByIdForUpdate(cancelledInvoiceId)
                .orElseThrow(() -> new FinanceNotFoundException("Invoice not found: " + cancelledInvoiceId));

        if (oldInvoice.getStatus() != InvoiceStatus.CANCELLED) {
            throw new FinanceConflictException("NOT_CANCELLED", "Only a CANCELLED invoice can be reissued.");
        }
        if (invoiceRepository.findActiveBySourceRef(oldInvoice.getSourceRef()).isPresent()) {
            throw new FinanceConflictException(
                    "ACTIVE_INVOICE_EXISTS",
                    "An active invoice already exists for source reference: " + oldInvoice.getSourceRef()
            );
        }

        List<InvoiceLine> oldLines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(oldInvoice.getId());
        List<LineSpec> lineSpecs = new ArrayList<>();
        for (InvoiceLine oldLine : oldLines) {
            boolean isGov = oldLine.getIncomeType() == IncomeType.GOVERNMENT_FEE;
            lineSpecs.add(new LineSpec(
                    oldLine.getIncomeType(),
                    oldLine.getDescription(),
                    oldLine.getQuantity(),
                    FinanceConstants.money(oldLine.getUnitPrice()),
                    isGov,
                    oldLine.getLessonId()
            ));
        }

        LocalDate issuedOn = FinanceConstants.todayIst();
        CommonIntegrationService.SchoolDetails school = commonIntegrationService.getSchoolDetails();
        CommonIntegrationService.GstSettings gst = commonIntegrationService.getGstSettings();
        String newInvoiceNo = numberSeriesService.nextInvoiceNo(issuedOn);
        boolean isEnrolment = oldInvoice.getSourceRef().startsWith("ENROLMENT:");

        Invoice newInvoice = createAndIssueInvoice(
                newInvoiceNo,
                oldInvoice.getSourceRef(),
                oldInvoice.getId(),
                issuedOn,
                oldInvoice.getLearnerId(),
                oldInvoice.getLearnerName(),
                oldInvoice.getLearnerPhone(),
                oldInvoice.getLearnerEmail(),
                oldInvoice.getLearnerAddress(),
                oldInvoice.getEnrolmentId(),
                oldInvoice.getCourseCode(),
                oldInvoice.getCourseName(),
                school,
                gst,
                lineSpecs,
                isEnrolment,
                null,
                null
        );

        List<Instalment> newInstalments = isEnrolment
                ? createDefaultEnrolmentInstalments(newInvoice, issuedOn)
                : createSingleInstalment(newInvoice, "Invoice " + newInvoiceNo, issuedOn);

        List<InvoiceLine> newLines = invoiceLineRepository.findByInvoiceIdOrderByCreatedAtAsc(newInvoice.getId());
        return invoiceMapper.toDetail(newInvoice, newLines, newInstalments);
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

    /**
     * M1, M2, M32: calculates GST ONCE on the total of all taxable lines, then distributes
     * taxable/CGST/SGST across each taxable line with the last line absorbing rounding remainders.
     * Guarantees:
     *   sum(line.taxable) == invoice.taxable
     *   sum(line.cgst)    == invoice.cgst
     *   sum(line.sgst)    == invoice.sgst
     *   sum(line.gst)     == invoice.cgst + invoice.sgst
     *   taxable + cgst + sgst == schoolFeeTotal
     */
    private Invoice createAndIssueInvoice(
            String invoiceNo,
            String sourceRef,
            UUID replacesInvoiceId,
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
        List<LineSpec> taxableSpecs = new ArrayList<>();
        List<LineSpec> govSpecs = new ArrayList<>();
        BigDecimal taxableInputTotal = FinanceConstants.ZERO;
        BigDecimal totalGovFee = FinanceConstants.ZERO;

        for (LineSpec spec : lineSpecs) {
            if (spec.governmentFee()) {
                govSpecs.add(spec);
                totalGovFee = totalGovFee.add(FinanceConstants.money(spec.amount()));
            } else {
                taxableSpecs.add(spec);
                taxableInputTotal = taxableInputTotal.add(FinanceConstants.money(spec.amount()));
            }
        }

        // Calculate tax ONCE on the combined taxable bill total (M1 & M2)
        GstCalculationService.TaxBreakdown totalTax = gstCalculationService.calculateTaxableLine(
                taxableInputTotal,
                gst.ratePercent(),
                gst.priceIncludesGst()
        );
        BigDecimal totalTaxable = taxableSpecs.isEmpty() ? FinanceConstants.ZERO : totalTax.taxableAmount();
        BigDecimal totalCgst = taxableSpecs.isEmpty() ? FinanceConstants.ZERO : totalTax.cgstAmount();
        BigDecimal totalSgst = taxableSpecs.isEmpty() ? FinanceConstants.ZERO : totalTax.sgstAmount();
        BigDecimal totalGst = taxableSpecs.isEmpty() ? FinanceConstants.ZERO : totalTax.gstAmount();
        BigDecimal totalSchoolFee = taxableSpecs.isEmpty() ? FinanceConstants.ZERO : totalTax.lineTotal();
        BigDecimal grandTotal = totalSchoolFee.add(totalGovFee).setScale(2, RoundingMode.HALF_UP);

        // M30: 100% discount (₹0 grand total) is marked PAID immediately
        InvoiceStatus initialStatus = grandTotal.signum() == 0 ? InvoiceStatus.PAID : InvoiceStatus.ISSUED;

        List<InvoiceLine> pendingLines = new ArrayList<>();
        BigDecimal allocatedGst = FinanceConstants.ZERO;
        BigDecimal allocatedCgst = FinanceConstants.ZERO;
        BigDecimal allocatedSgst = FinanceConstants.ZERO;
        BigDecimal allocatedTaxable = FinanceConstants.ZERO;

        for (int i = 0; i < taxableSpecs.size(); i++) {
            LineSpec spec = taxableSpecs.get(i);
            BigDecimal specAmount = FinanceConstants.money(spec.amount());
            boolean isLast = (i == taxableSpecs.size() - 1);

            BigDecimal lineTaxable;
            BigDecimal lineGst;
            BigDecimal lineCgst;
            BigDecimal lineSgst;
            BigDecimal lineTotal;

            if (taxableInputTotal.signum() == 0) {
                lineTaxable = FinanceConstants.ZERO;
                lineGst = FinanceConstants.ZERO;
                lineCgst = FinanceConstants.ZERO;
                lineSgst = FinanceConstants.ZERO;
                lineTotal = FinanceConstants.ZERO;
            } else if (gst.priceIncludesGst()) {
                lineTotal = specAmount;
                if (isLast) {
                    lineGst = totalGst.subtract(allocatedGst);
                    lineCgst = totalCgst.subtract(allocatedCgst);
                    lineSgst = totalSgst.subtract(allocatedSgst);
                    lineTaxable = totalTaxable.subtract(allocatedTaxable);
                } else {
                    lineCgst = totalCgst.multiply(specAmount)
                            .divide(taxableInputTotal, 2, RoundingMode.HALF_UP);
                    lineSgst = totalSgst.multiply(specAmount)
                            .divide(taxableInputTotal, 2, RoundingMode.HALF_UP);
                    lineGst = lineCgst.add(lineSgst);
                    lineTaxable = lineTotal.subtract(lineGst);
                }
            } else {
                lineTaxable = specAmount;
                if (isLast) {
                    lineGst = totalGst.subtract(allocatedGst);
                    lineCgst = totalCgst.subtract(allocatedCgst);
                    lineSgst = totalSgst.subtract(allocatedSgst);
                } else {
                    lineCgst = totalCgst.multiply(specAmount)
                            .divide(taxableInputTotal, 2, RoundingMode.HALF_UP);
                    lineSgst = totalSgst.multiply(specAmount)
                            .divide(taxableInputTotal, 2, RoundingMode.HALF_UP);
                    lineGst = lineCgst.add(lineSgst);
                }
                lineTotal = lineTaxable.add(lineGst);
            }

            allocatedTaxable = allocatedTaxable.add(lineTaxable);
            allocatedGst = allocatedGst.add(lineGst);
            allocatedCgst = allocatedCgst.add(lineCgst);
            allocatedSgst = allocatedSgst.add(lineSgst);

            pendingLines.add(InvoiceLine.builder()
                    .invoiceNo(invoiceNo)
                    .issuedOn(issuedOn)
                    .invoiceStatus(initialStatus)
                    .learnerId(learnerId)
                    .courseCode(courseCode)
                    .courseName(courseName)
                    .incomeType(spec.incomeType())
                    .description(spec.description())
                    .taxCode(FinanceConstants.DEFAULT_TRAINING_SAC)
                    .quantity(spec.quantity())
                    .unitPrice(specAmount)
                    .taxableAmount(lineTaxable)
                    .gstRatePercent(totalTax.gstRatePercent())
                    .gstAmount(lineGst)
                    .cgstAmount(lineCgst)
                    .sgstAmount(lineSgst)
                    .lineTotal(lineTotal)
                    .lessonId(spec.lessonId())
                    .build());
        }

        for (LineSpec spec : govSpecs) {
            GstCalculationService.TaxBreakdown tax = gstCalculationService.calculateGovernmentFeeLine(spec.amount());
            pendingLines.add(InvoiceLine.builder()
                    .invoiceNo(invoiceNo)
                    .issuedOn(issuedOn)
                    .invoiceStatus(initialStatus)
                    .learnerId(learnerId)
                    .courseCode(courseCode)
                    .courseName(courseName)
                    .incomeType(spec.incomeType())
                    .description(spec.description())
                    .taxCode(null)
                    .quantity(spec.quantity())
                    .unitPrice(FinanceConstants.money(spec.amount()))
                    .taxableAmount(tax.taxableAmount())
                    .gstRatePercent(tax.gstRatePercent())
                    .gstAmount(tax.gstAmount())
                    .cgstAmount(tax.cgstAmount())
                    .sgstAmount(tax.sgstAmount())
                    .lineTotal(tax.lineTotal())
                    .lessonId(spec.lessonId())
                    .build());
        }

        Invoice invoice = Invoice.builder()
                .invoiceNo(invoiceNo)
                .learnerId(learnerId)
                .learnerName(learnerName)
                .learnerPhone(learnerPhone)
                .learnerEmail(FinanceConstants.normalizeEmailOrNull(learnerEmail))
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
                .creditedAmount(FinanceConstants.ZERO)
                .status(initialStatus)
                .sourceRef(sourceRef)
                .replacesInvoiceId(replacesInvoiceId)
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
                int enrolDelta = (isEnrolment && isEnrolmentIncomeType(line.getIncomeType())) ? 1 : 0;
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

    private List<Instalment> createDefaultEnrolmentInstalments(Invoice invoice, LocalDate issuedOn) {
        if (invoice.getGrandTotal().signum() == 0) {
            return List.of();
        }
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
        return instalmentRepository.saveAll(instalments);
    }

    private List<Instalment> createSingleInstalment(Invoice invoice, String label, LocalDate issuedOn) {
        if (invoice.getGrandTotal().signum() == 0) {
            return List.of();
        }
        Instalment inst = Instalment.builder()
                .invoiceId(invoice.getId())
                .invoiceNo(invoice.getInvoiceNo())
                .learnerId(invoice.getLearnerId())
                .learnerName(invoice.getLearnerName())
                .learnerPhone(invoice.getLearnerPhone())
                .courseName(invoice.getCourseName())
                .instalmentNo(1)
                .label(label)
                .dueOn(issuedOn)
                .dueBeforeTest(Boolean.FALSE)
                .amount(invoice.getGrandTotal())
                .paidAmount(FinanceConstants.ZERO)
                .status(InstalmentStatus.PENDING)
                .build();
        return List.of(instalmentRepository.save(inst));
    }

    private boolean isEnrolmentIncomeType(IncomeType incomeType) {
        return incomeType == IncomeType.COURSE_FEE || incomeType == IncomeType.REFRESHER;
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
