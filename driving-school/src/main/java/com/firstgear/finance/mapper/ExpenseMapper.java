package com.firstgear.finance.mapper;

import com.firstgear.finance.dto.response.ExpenseResponse;
import com.firstgear.finance.entity.Expense;
import org.springframework.stereotype.Component;

@Component
public class ExpenseMapper {

    public ExpenseResponse toResponse(Expense expense) {
        return new ExpenseResponse(
                expense.getId(),
                expense.getExpenseOn(),
                expense.getCategory(),
                expense.getDescription(),
                expense.getAmount(),
                expense.getVehicleId(),
                expense.getVehicleCode(),
                expense.getMode(),
                expense.getSourceRef(),
                expense.getBillPath(),
                expense.getVersion(),
                expense.getCreatedAt(),
                expense.getUpdatedAt()
        );
    }
}
