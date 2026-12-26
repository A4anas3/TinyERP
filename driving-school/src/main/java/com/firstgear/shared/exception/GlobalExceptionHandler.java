package com.firstgear.shared.exception;

import com.firstgear.shared.dto.response.ErrorResponse;
import com.firstgear.shared.util.TraceIdFilter;
import jakarta.persistence.OptimisticLockException;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.data.mapping.PropertyReferenceException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.time.DateTimeException;
import java.util.ArrayList;
import java.util.List;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<ErrorResponse> handleConflict(ConflictException ex) {
        ErrorResponse body = new ErrorResponse(
                ex.getCode(),
                ex.getMessage(),
                List.of(),
                TraceIdFilter.currentTraceId(),
                ex.getAlternativeSlots()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }

    @ExceptionHandler(AppException.class)
    public ResponseEntity<ErrorResponse> handleAppException(AppException ex) {
        ErrorResponse body = new ErrorResponse(
                ex.getCode(),
                ex.getMessage(),
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(ex.getStatus()).body(body);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        List<ErrorResponse.FieldErrorItem> fieldErrors = new ArrayList<>();
        for (FieldError fe : ex.getBindingResult().getFieldErrors()) {
            fieldErrors.add(new ErrorResponse.FieldErrorItem(fe.getField(), fe.getDefaultMessage()));
        }
        ErrorResponse body = new ErrorResponse(
                "VALIDATION_ERROR",
                "One or more fields are invalid",
                fieldErrors,
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErrorResponse> handleConstraintViolation(ConstraintViolationException ex) {
        List<ErrorResponse.FieldErrorItem> fieldErrors = ex.getConstraintViolations().stream()
                .map(v -> new ErrorResponse.FieldErrorItem(v.getPropertyPath().toString(), v.getMessage()))
                .toList();
        ErrorResponse body = new ErrorResponse(
                "VALIDATION_ERROR",
                "Constraint validation failed",
                fieldErrors,
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler({OptimisticLockException.class, OptimisticLockingFailureException.class})
    public ResponseEntity<ErrorResponse> handleOptimisticLock(Exception ex) {
        ErrorResponse body = new ErrorResponse(
                "VERSION_CONFLICT",
                "This record was updated by someone else. Please refresh and try again.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrity(DataIntegrityViolationException ex) {
        log.warn("Data integrity violation [traceId={}]: {}", TraceIdFilter.currentTraceId(), ex.getMostSpecificCause().getMessage());
        ErrorResponse body = new ErrorResponse(
                "DATA_CONFLICT",
                "The request conflicts with existing data or constraints.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }

    /**
     * Lock timeouts and deadlocks: nothing was saved, so the caller can simply retry.
     */
    @ExceptionHandler(PessimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> handleLockFailure(PessimisticLockingFailureException ex) {
        log.warn("Lock failure [traceId={}]: {}", TraceIdFilter.currentTraceId(), ex.getMostSpecificCause().getMessage());
        ErrorResponse body = new ErrorResponse(
                "CONCURRENT_UPDATE",
                "This record is being changed by someone else. Please try again.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex) {
        ErrorResponse body = new ErrorResponse(
                "FORBIDDEN",
                "You do not have permission to perform this action.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(body);
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class,
            PropertyReferenceException.class,
            DateTimeException.class
    })
    public ResponseEntity<ErrorResponse> handleBadInput(Exception ex) {
        ErrorResponse body = new ErrorResponse(
                "BAD_REQUEST",
                "Invalid request format or parameter.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.badRequest().body(body);
    }

    /**
     * Unknown path, wrong method or wrong content type: keep Spring's own status instead of reporting a 500.
     */
    @ExceptionHandler({
            NoResourceFoundException.class,
            HttpRequestMethodNotSupportedException.class,
            HttpMediaTypeNotSupportedException.class,
            HttpMediaTypeNotAcceptableException.class
    })
    public ResponseEntity<ErrorResponse> handleRequestMismatch(Exception ex) {
        HttpStatus status = HttpStatus.valueOf(((org.springframework.web.ErrorResponse) ex).getStatusCode().value());
        String safeMessage = switch (status) {
            case NOT_FOUND -> "No such endpoint.";
            case METHOD_NOT_ALLOWED -> "HTTP method is not allowed for this endpoint.";
            case UNSUPPORTED_MEDIA_TYPE -> "Unsupported media type.";
            case NOT_ACCEPTABLE -> "Requested media type is not acceptable.";
            default -> "Request cannot be processed.";
        };
        if (status != HttpStatus.NOT_FOUND) {
            log.debug("Request mismatch [traceId={}, status={}]: {}", TraceIdFilter.currentTraceId(), status, ex.getMessage());
        }
        ErrorResponse body = new ErrorResponse(
                status.name(),
                safeMessage,
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(body);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgument(IllegalArgumentException ex) {
        log.warn("Invalid argument [traceId={}]: {}", TraceIdFilter.currentTraceId(), ex.getMessage());
        ErrorResponse body = new ErrorResponse(
                "BAD_REQUEST",
                "Invalid request argument.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleGeneric(Exception ex) {
        log.error("Unhandled error [traceId={}]", TraceIdFilter.currentTraceId(), ex);
        ErrorResponse body = new ErrorResponse(
                "INTERNAL_ERROR",
                "An unexpected error occurred.",
                List.of(),
                TraceIdFilter.currentTraceId()
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(body);
    }
}
