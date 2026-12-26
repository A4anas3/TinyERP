package com.firstgear.finance.exception;

import com.firstgear.shared.exception.AppException;
import org.springframework.http.HttpStatus;

/**
 * Extends AppException so the status survives when a finance listener refuses a request that came in through
 * another module's controller; FinanceExceptionHandler only covers finance controllers.
 */
public class FinanceException extends AppException {

    public FinanceException(HttpStatus status, String code, String message) {
        super(status, code, message);
    }
}
