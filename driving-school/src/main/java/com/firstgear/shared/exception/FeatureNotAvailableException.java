package com.firstgear.shared.exception;

import org.springframework.http.HttpStatus;

public class FeatureNotAvailableException extends AppException {
    public FeatureNotAvailableException(String message) {
        super(HttpStatus.NOT_IMPLEMENTED, "NOT_AVAILABLE_YET", message);
    }
}
