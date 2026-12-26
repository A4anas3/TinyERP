package com.firstgear.shared.exception;

import org.springframework.http.HttpStatus;

import java.util.List;

public class ConflictException extends AppException {

    private final List<String> alternativeSlots;

    public ConflictException(String code, String message) {
        this(code, message, List.of());
    }

    public ConflictException(String message) {
        this("CONFLICT", message, List.of());
    }

    public ConflictException(String code, String message, List<String> alternativeSlots) {
        super(HttpStatus.CONFLICT, code, message);
        this.alternativeSlots = alternativeSlots == null ? List.of() : List.copyOf(alternativeSlots);
    }

    public List<String> getAlternativeSlots() {
        return alternativeSlots;
    }
}
