package com.firstgear.finance.exception;

import org.springframework.http.HttpStatus;

public class FinanceConflictException extends FinanceException {
    public FinanceConflictException(String message) {
        super(HttpStatus.CONFLICT, "CONFLICT", message);
    }

    public FinanceConflictException(String code, String message) {
        super(HttpStatus.CONFLICT, code, message);
    }
}
