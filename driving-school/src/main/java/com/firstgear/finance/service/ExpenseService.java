package com.firstgear.finance.service;

import com.firstgear.finance.dto.request.CreateExpenseRequest;
import com.firstgear.finance.dto.request.UpdateExpenseRequest;
import com.firstgear.finance.dto.response.ExpenseResponse;
import com.firstgear.finance.entity.Expense;
import com.firstgear.finance.entity.ExpenseCategory;
import com.firstgear.finance.entity.ExpenseMode;
import com.firstgear.finance.exception.FinanceBadRequestException;
import com.firstgear.finance.exception.FinanceConflictException;
import com.firstgear.finance.exception.FinanceForbiddenException;
import com.firstgear.finance.exception.FinanceNotFoundException;
import com.firstgear.finance.mapper.ExpenseMapper;
import com.firstgear.finance.repository.ExpenseRepository;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.VehicleCostRecorded;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final ExpenseMapper expenseMapper;
    private final SummaryService summaryService;
    private final FinanceAccessService accessService;

    @Transactional
    public ExpenseResponse createExpense(CreateExpenseRequest request) {
        accessService.requireStaffOrOwner();
        // M5: STAFF may never create SALARY expenses
        if (request.category() == ExpenseCategory.SALARY && !accessService.isOwner()) {
            throw new FinanceForbiddenException("Only OWNER may manage salary expenses");
        }
        // M17: require vehicleCode when vehicleId is provided
        validateVehicleFields(request.vehicleId(), request.vehicleCode());

        BigDecimal amount = FinanceConstants.money(request.amount());

        Expense expense = Expense.builder()
                .expenseOn(request.expenseOn())
                .category(request.category())
                .description(request.description())
                .amount(amount)
                .vehicleId(request.vehicleId())
                .vehicleCode(request.vehicleCode() == null || request.vehicleCode().isBlank()
                        ? null : request.vehicleCode().trim())
                .mode(request.mode())
                .billPath(request.billPath())
                .build();
        expense.setCreatedByEmail(accessService.emailLower());
        expense = expenseRepository.saveAndFlush(expense);

        summaryService.recordExpenseDelta(expense.getExpenseOn(), amount);
        return expenseMapper.toResponse(expense);
    }

    @Transactional(readOnly = true)
    public PageResponse<ExpenseResponse> listExpenses(
            ExpenseCategory category,
            UUID vehicleId,
            LocalDate from,
            LocalDate to,
            Pageable pageable
    ) {
        accessService.requireStaffOrOwner();
        boolean includeSalary = accessService.isOwner();
        // M5: even if STAFF explicitly filters category=SALARY, never return SALARY rows
        if (!includeSalary && category == ExpenseCategory.SALARY) {
            return new PageResponse<>(java.util.List.of(), pageable.getPageNumber(), pageable.getPageSize(), 0, 0);
        }
        Page<ExpenseResponse> page = expenseRepository.searchExpenses(
                includeSalary, category, vehicleId, from, to, pageable
        );
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Transactional
    public ExpenseResponse updateExpense(UUID id, UpdateExpenseRequest request) {
        accessService.requireStaffOrOwner();
        Expense expense = expenseRepository.findById(id)
                .orElseThrow(() -> new FinanceNotFoundException("Expense not found: " + id));

        // M5: STAFF may never modify SALARY expenses (check BEFORE disclosing other conflicts)
        if (!accessService.isOwner()
                && (expense.getCategory() == ExpenseCategory.SALARY || request.category() == ExpenseCategory.SALARY)) {
            throw new FinanceForbiddenException("Only OWNER may manage salary expenses");
        }

        // M5 / M12: refuse edits to system-generated rows that carry a source_ref
        if (expense.getSourceRef() != null && !expense.getSourceRef().isBlank()) {
            String message = expense.getSourceRef().startsWith("PAYROLL:")
                    ? "This salary expense was generated from Payroll and cannot be edited here."
                    : "This expense came from Fleet; correct it in Fleet.";
            throw new FinanceConflictException("MANAGED_EXPENSE", message);
        }

        if (!Objects.equals(expense.getVersion(), request.version())) {
            throw new FinanceConflictException("OPTIMISTIC_LOCK", "Expense was modified by another user. Please refresh.");
        }

        UUID effectiveVehicleId = request.vehicleId() != null ? request.vehicleId() : expense.getVehicleId();
        String effectiveVehicleCode = request.vehicleCode() != null ? request.vehicleCode() : expense.getVehicleCode();
        validateVehicleFields(effectiveVehicleId, effectiveVehicleCode);

        LocalDate oldDate = expense.getExpenseOn();
        BigDecimal oldAmount = FinanceConstants.money(expense.getAmount());

        if (request.expenseOn() != null) {
            expense.setExpenseOn(request.expenseOn());
        }
        if (request.category() != null) {
            expense.setCategory(request.category());
        }
        if (request.amount() != null) {
            expense.setAmount(FinanceConstants.money(request.amount()));
        }
        if (request.description() != null) {
            expense.setDescription(request.description());
        }
        if (request.vehicleId() != null) {
            expense.setVehicleId(request.vehicleId());
        }
        if (request.vehicleCode() != null) {
            expense.setVehicleCode(request.vehicleCode().isBlank() ? null : request.vehicleCode().trim());
        }
        if (request.mode() != null) {
            expense.setMode(request.mode());
        }
        if (request.billPath() != null) {
            expense.setBillPath(request.billPath());
        }

        expense = expenseRepository.saveAndFlush(expense);
        applyExpenseSummaryAdjustment(oldDate, oldAmount, expense.getExpenseOn(), expense.getAmount());

        return expenseMapper.toResponse(expense);
    }

    /**
     * Upserts or corrects an expense originating from Fleet's VehicleCostRecorded event.
     * Uses sourceRef (e.g. FUEL:{id}, SERVICE:{id}, PAPER:{id}, FINE:{id}) for idempotency & corrections.
     * Stores the absolute newAmount; a deleted bill arrives as newAmount 0. The event has no bill path, so
     * a billPath set by staff is left untouched.
     */
    @Transactional
    public void upsertFromVehicleCost(VehicleCostRecorded event) {
        ExpenseCategory category = mapVehicleCostCategory(event.category());
        LocalDate expenseOn = event.costOn() != null ? event.costOn() : FinanceConstants.todayIst();
        BigDecimal newAmount = FinanceConstants.money(event.newAmount());
        String sourceRef = event.sourceRef();

        var existingOpt = expenseRepository.findBySourceRef(sourceRef);
        if (existingOpt.isPresent()) {
            Expense existing = existingOpt.get();
            LocalDate oldDate = existing.getExpenseOn();
            BigDecimal oldAmount = FinanceConstants.money(existing.getAmount());

            existing.setExpenseOn(expenseOn);
            existing.setCategory(category);
            existing.setAmount(newAmount);
            existing.setDescription(event.description());
            existing.setVehicleId(event.vehicleId());
            existing.setVehicleCode(event.vehicleCode());
            expenseRepository.saveAndFlush(existing);

            applyExpenseSummaryAdjustment(oldDate, oldAmount, expenseOn, newAmount);
            log.info("Updated vehicle expense {} from {} to {}", sourceRef, oldAmount, newAmount);
        } else {
            Expense created = Expense.builder()
                    .expenseOn(expenseOn)
                    .category(category)
                    .description(event.description())
                    .amount(newAmount)
                    .vehicleId(event.vehicleId())
                    .vehicleCode(event.vehicleCode())
                    .sourceRef(sourceRef)
                    .build();
            created.setCreatedByEmail("system");
            expenseRepository.saveAndFlush(created);
            summaryService.recordExpenseDelta(expenseOn, newAmount);
        }
    }

    @Transactional
    public Expense createSalaryExpense(
            UUID payrollId,
            String instructorName,
            LocalDate month,
            LocalDate paidOn,
            BigDecimal netAmount,
            ExpenseMode paymentMode
    ) {
        String sourceRef = "PAYROLL:" + payrollId;
        var existingOpt = expenseRepository.findBySourceRef(sourceRef);
        if (existingOpt.isPresent()) {
            return existingOpt.get();
        }
        Expense expense = Expense.builder()
                .expenseOn(paidOn)
                .category(ExpenseCategory.SALARY)
                .description("Instructor salary - " + instructorName + " (" + month.getYear() + "-"
                        + String.format("%02d", month.getMonthValue()) + ")")
                .amount(FinanceConstants.money(netAmount))
                .mode(paymentMode)
                .sourceRef(sourceRef)
                .build();
        expense.setCreatedByEmail(accessService.emailLower());
        expense = expenseRepository.saveAndFlush(expense);
        summaryService.recordExpenseDelta(paidOn, expense.getAmount());
        return expense;
    }

    private void validateVehicleFields(UUID vehicleId, String vehicleCode) {
        if (vehicleId != null && (vehicleCode == null || vehicleCode.isBlank())) {
            throw new FinanceBadRequestException("vehicleCode is required when vehicleId is provided");
        }
    }

    private void applyExpenseSummaryAdjustment(
            LocalDate oldDate,
            BigDecimal oldAmount,
            LocalDate newDate,
            BigDecimal newAmount
    ) {
        if (oldDate.equals(newDate)) {
            BigDecimal delta = newAmount.subtract(oldAmount);
            if (delta.signum() != 0) {
                summaryService.recordExpenseDelta(newDate, delta);
            }
        } else {
            summaryService.recordExpenseDelta(oldDate, oldAmount.negate());
            summaryService.recordExpenseDelta(newDate, newAmount);
        }
    }

    private ExpenseCategory mapVehicleCostCategory(String costType) {
        if (costType == null) {
            return ExpenseCategory.OTHER;
        }
        return switch (costType.trim().toUpperCase()) {
            case "FUEL" -> ExpenseCategory.FUEL;
            case "SERVICE", "REPAIR" -> ExpenseCategory.SERVICE;
            case "PAPER", "VEHICLE_PAPER", "DOCUMENT", "INSURANCE", "PUC", "FITNESS", "PERMIT", "ROAD_TAX" ->
                    ExpenseCategory.VEHICLE_PAPER;
            case "FINE", "CHALLAN" -> ExpenseCategory.FINE;
            default -> ExpenseCategory.OTHER;
        };
    }
}
