package com.firstgear.finance;

import com.firstgear.finance.exception.FinanceException;
import com.firstgear.shared.dto.response.ErrorResponse;
import com.firstgear.shared.exception.AppException;
import com.firstgear.shared.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import static org.assertj.core.api.Assertions.assertThat;

class FinanceWaitingFixesTest {

    @Test
    void m22_financeExceptionExtendsAppExceptionAndPreservesStatus() {
        FinanceException ex = new FinanceException(
                HttpStatus.CONFLICT, "DUPLICATE_INVOICE", "Invoice already exists.");

        assertThat(ex).isInstanceOf(AppException.class);

        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        ResponseEntity<ErrorResponse> response = handler.handleAppException(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("DUPLICATE_INVOICE");
        assertThat(response.getBody().message()).isEqualTo("Invoice already exists.");
    }
}
