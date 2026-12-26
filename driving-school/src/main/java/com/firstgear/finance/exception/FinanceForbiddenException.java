package com.firstgear.finance.exception;

import org.springframework.http.HttpStatus;

public class FinanceForbiddenException extends FinanceException {
    public FinanceForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, "FORBIDDEN", message);
    }
}
