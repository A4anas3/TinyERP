package com.firstgear.finance.repository;

import com.firstgear.finance.dto.response.ExpenseResponse;
import com.firstgear.finance.entity.Expense;
import com.firstgear.finance.entity.ExpenseCategory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExpenseRepository extends JpaRepository<Expense, UUID> {

    Optional<Expense> findBySourceRef(String sourceRef);

    @Query("""
            SELECT new com.firstgear.finance.dto.response.ExpenseResponse(
                e.id, e.expenseOn, e.category, e.description, e.amount,
                e.vehicleId, e.vehicleCode, e.mode, e.sourceRef, e.billPath,
                e.version, e.createdAt, e.updatedAt
            )
            FROM Expense e
            WHERE (:includeSalary = true OR e.category <> com.firstgear.finance.entity.ExpenseCategory.SALARY)
              AND (:category IS NULL OR e.category = :category)
              AND (:vehicleId IS NULL OR e.vehicleId = :vehicleId)
              AND e.expenseOn >= COALESCE(:fromDate, e.expenseOn)
              AND e.expenseOn <= COALESCE(:toDate, e.expenseOn)
            """)
    Page<ExpenseResponse> searchExpenses(
            @Param("includeSalary") boolean includeSalary,
            @Param("category") ExpenseCategory category,
            @Param("vehicleId") UUID vehicleId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            Pageable pageable
    );

    @Query(value = """
            SELECT COALESCE(NULLIF(btrim(e.vehicle_code), ''), CAST(e.vehicle_id AS text)) AS vehicle_code,
                   COALESCE(SUM(e.amount), 0) AS total_cost
            FROM finance.expense e
            WHERE (e.vehicle_code IS NOT NULL OR e.vehicle_id IS NOT NULL)
              AND e.expense_on BETWEEN :fromDate AND :toDate
            GROUP BY COALESCE(NULLIF(btrim(e.vehicle_code), ''), CAST(e.vehicle_id AS text))
            ORDER BY total_cost DESC
            """, nativeQuery = true)
    List<VehicleCostAggregate> aggregateCostByVehicle(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query(value = """
            SELECT e.expense_on AS summary_on,
                   COALESCE(SUM(e.amount), 0) AS total_expenses
            FROM finance.expense e
            WHERE e.expense_on BETWEEN :fromDate AND :toDate
            GROUP BY e.expense_on
            """, nativeQuery = true)
    List<DailyExpenseAggregate> aggregateDailyExpenses(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT e FROM Expense e
            WHERE e.expenseOn BETWEEN :fromDate AND :toDate
            ORDER BY e.expenseOn DESC, e.createdAt DESC
            """)
    List<Expense> findBetween(@Param("fromDate") LocalDate fromDate, @Param("toDate") LocalDate toDate);

    interface VehicleCostAggregate {
        String getVehicle_code();
        BigDecimal getTotal_cost();
    }

    interface DailyExpenseAggregate {
        LocalDate getSummary_on();
        BigDecimal getTotal_expenses();
    }
}
