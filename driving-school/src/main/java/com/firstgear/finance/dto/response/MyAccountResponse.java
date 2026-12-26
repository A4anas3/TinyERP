package com.firstgear.finance.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record MyAccountResponse(
        UUID learnerId,
        String learnerName,
        String courseName,
        BigDecimal totalBilled,
        BigDecimal totalPaid,
        BigDecimal totalDue,
        BigDecimal overdueAmount,
        LocalDate nextDueOn,
        OffsetDateTime lastPaymentAt,
        Boolean needsSettlement,
        List<InvoiceSummaryResponse> invoices,
        List<InstalmentResponse> openInstalments,
        List<PaymentResponse> recentPayments
) {}
