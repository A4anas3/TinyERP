package com.firstgear.finance.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Exact paise-level GST calculator.
 * Ensures:
 *  - inclusive: 10500 @ 18% -> taxable = 8898.31, gst = 1601.69, cgst = 800.85, sgst = 800.84, total = 10500.00
 *  - exclusive: taxable = amount, gst = round(amount * rate / 100), total = taxable + gst
 *  - government fee: gstRate = 0, gst = 0, cgst = 0, sgst = 0
 */
@Service
public class GstCalculationService {

    public record TaxBreakdown(
            BigDecimal taxableAmount,
            BigDecimal gstRatePercent,
            BigDecimal gstAmount,
            BigDecimal cgstAmount,
            BigDecimal sgstAmount,
            BigDecimal lineTotal
    ) {}

    public TaxBreakdown calculateTaxableLine(
            BigDecimal amount,
            BigDecimal gstRatePercent,
            boolean priceIncludesGst
    ) {
        BigDecimal normalizedAmount = FinanceConstants.money(amount);
        BigDecimal normalizedRate = gstRatePercent == null
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : gstRatePercent.setScale(2, RoundingMode.HALF_UP);

        if (normalizedAmount.signum() == 0 || normalizedRate.signum() == 0) {
            return new TaxBreakdown(
                    normalizedAmount,
                    normalizedRate,
                    FinanceConstants.ZERO,
                    FinanceConstants.ZERO,
                    FinanceConstants.ZERO,
                    normalizedAmount
            );
        }

        BigDecimal taxable;
        BigDecimal gstTotal;
        BigDecimal lineTotal;

        if (priceIncludesGst) {
            BigDecimal divisor = BigDecimal.ONE.add(
                    normalizedRate.divide(FinanceConstants.HUNDRED, 10, RoundingMode.HALF_UP)
            );
            taxable = normalizedAmount.divide(divisor, 2, RoundingMode.HALF_UP);
            gstTotal = normalizedAmount.subtract(taxable).setScale(2, RoundingMode.HALF_UP);
            lineTotal = normalizedAmount;
        } else {
            taxable = normalizedAmount;
            gstTotal = taxable.multiply(normalizedRate)
                    .divide(FinanceConstants.HUNDRED, 2, RoundingMode.HALF_UP);
            lineTotal = taxable.add(gstTotal).setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal cgst = gstTotal.divide(FinanceConstants.TWO, 2, RoundingMode.HALF_UP);
        BigDecimal sgst = gstTotal.subtract(cgst).setScale(2, RoundingMode.HALF_UP);

        return new TaxBreakdown(taxable, normalizedRate, gstTotal, cgst, sgst, lineTotal);
    }

    public TaxBreakdown calculateGovernmentFeeLine(BigDecimal amount) {
        BigDecimal normalizedAmount = FinanceConstants.money(amount);
        return new TaxBreakdown(
                normalizedAmount,
                FinanceConstants.ZERO,
                FinanceConstants.ZERO,
                FinanceConstants.ZERO,
                FinanceConstants.ZERO,
                normalizedAmount
        );
    }
}
