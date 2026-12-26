package com.firstgear.finance.exception;

import org.springframework.http.HttpStatus;

public class FinanceNotFoundException extends FinanceException {
    public FinanceNotFoundException(String message) {
        super(HttpStatus.NOT_FOUND, "NOT_FOUND", message);
    }
}
