package com.firstgear.finance.exception;

import org.springframework.http.HttpStatus;

public class FinanceBadRequestException extends FinanceException {
    public FinanceBadRequestException(String message) {
        super(HttpStatus.BAD_REQUEST, "BAD_REQUEST", message);
    }
}
