package com.firstgear.shared.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * Standard error response format for every module.
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ErrorResponse(
        String code,
        String message,
        List<FieldErrorItem> fieldErrors,
        String traceId,
        List<String> alternativeSlots
) {
    public ErrorResponse(String code, String message, List<FieldErrorItem> fieldErrors, String traceId) {
        this(code, message, fieldErrors, traceId, List.of());
    }

    public record FieldErrorItem(String field, String message) {
    }
}
