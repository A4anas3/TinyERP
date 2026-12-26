package com.firstgear.finance.service;

import com.firstgear.finance.entity.NumberSeries;
import com.firstgear.finance.repository.NumberSeriesRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/**
 * Generates sequential, gapless invoice and receipt numbers per Indian financial year (April–March).
 * MUST execute inside the caller's transaction (Propagation.MANDATORY) so that if issuing fails,
 * the number rolls back and leaves no gap. Row-level locking serializes concurrent issuers.
 */
@Service
@RequiredArgsConstructor
public class NumberSeriesService {

    private final NumberSeriesRepository numberSeriesRepository;

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextInvoiceNo(LocalDate issueDate) {
        String fy = FinanceConstants.financialYear(issueDate);
        return nextNumber("INVOICE:" + fy, "FG/" + fy + "/");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextReceiptNo(LocalDate paymentDate) {
        String fy = FinanceConstants.financialYear(paymentDate);
        return nextNumber("RECEIPT:" + fy, "RCP/" + fy + "/");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextCreditNoteNo(LocalDate issueDate) {
        String fy = FinanceConstants.financialYear(issueDate);
        return nextNumber("CREDIT_NOTE:" + fy, "CN/" + fy + "/");
    }

    private String nextNumber(String seriesKey, String prefix) {
        numberSeriesRepository.ensureSeries(seriesKey, prefix);
        NumberSeries series = numberSeriesRepository.findBySeriesKeyForUpdate(seriesKey)
                .orElseThrow(() -> new IllegalStateException("Failed to lock number series: " + seriesKey));
        int next = series.getLastNumber() + 1;
        series.setLastNumber(next);
        numberSeriesRepository.saveAndFlush(series);
        return series.getPrefix() + String.format("%04d", next);
    }
}
