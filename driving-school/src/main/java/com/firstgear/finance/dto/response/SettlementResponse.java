package com.firstgear.finance.dto.response;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record SettlementResponse(
        UUID learnerId,
        BigDecimal keptAmount,
        BigDecimal totalCredited,
        List<CreditNoteResponse> creditNotes,
        BigDecimal totalDue,
        boolean needsSettlement
) {}
