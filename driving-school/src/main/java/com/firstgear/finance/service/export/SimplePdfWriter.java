package com.firstgear.finance.service.export;

import com.firstgear.finance.dto.response.InvoiceDetailResponse;
import com.firstgear.finance.dto.response.InvoiceLineResponse;
import com.firstgear.finance.dto.response.ReceiptResponse;
import com.firstgear.finance.dto.response.ReportResponse;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Dependency-free PDF 1.4 generator for invoices, receipts, and reports.
 * Produces valid PDF documents readable by standard PDF viewers without external libraries.
 */
@Component
public class SimplePdfWriter {

    private static final int PAGE_WIDTH = 595;  // A4 pt
    private static final int PAGE_HEIGHT = 842; // A4 pt
    private static final int MARGIN_X = 40;
    private static final int START_Y = 800;
    private static final int LINE_HEIGHT = 14;
    private static final int MIN_Y = 48;

    public byte[] generateInvoicePdf(InvoiceDetailResponse invoice) {
        List<String> lines = new ArrayList<>();
        lines.add("TAX INVOICE - " + safe(invoice.schoolName()));
        if (invoice.schoolAddress() != null && !invoice.schoolAddress().isBlank()) {
            lines.add(invoice.schoolAddress());
        }
        if (invoice.schoolGstin() != null && !invoice.schoolGstin().isBlank()) {
            lines.add("GSTIN: " + invoice.schoolGstin());
        }
        lines.add("----------------------------------------------------------------------");
        lines.add("Invoice No: " + safe(invoice.invoiceNo()) + "    Issued On: " + safe(invoice.issuedOn())
                + "    Status: " + safe(invoice.status()));
        lines.add("Learner: " + safe(invoice.learnerName())
                + (invoice.learnerPhone() != null ? "  |  Phone: " + invoice.learnerPhone() : ""));
        if (invoice.learnerEmail() != null && !invoice.learnerEmail().isBlank()) {
            lines.add("Email: " + invoice.learnerEmail());
        }
        if (invoice.learnerAddress() != null && !invoice.learnerAddress().isBlank()) {
            lines.add("Address: " + invoice.learnerAddress());
        }
        if (invoice.courseName() != null) {
            lines.add("Course: " + invoice.courseName()
                    + (invoice.courseCode() != null ? " (" + invoice.courseCode() + ")" : ""));
        }
        lines.add("----------------------------------------------------------------------");
        lines.add("SCHOOL FEE ITEMS");
        for (InvoiceLineResponse l : invoice.lines()) {
            lines.add(String.format("%s | Qty:%d | Taxable:%s | GST(%s%%):%s | Total:%s",
                    safe(l.description()),
                    l.quantity(),
                    safe(l.taxableAmount()),
                    safe(l.gstRatePercent()),
                    safe(l.gstAmount()),
                    safe(l.lineTotal())));
        }
        lines.add("----------------------------------------------------------------------");
        lines.add("Taxable Amount: Rs. " + safe(invoice.taxableAmount()));
        lines.add("CGST:           Rs. " + safe(invoice.cgstAmount()));
        lines.add("SGST:           Rs. " + safe(invoice.sgstAmount()));
        lines.add("School Total:   Rs. " + safe(invoice.schoolFeeTotal()));

        if (!invoice.governmentFeeLines().isEmpty()) {
            lines.add("----------------------------------------------------------------------");
            lines.add("GOVERNMENT FEES (NO GST - NOT SCHOOL INCOME)");
            for (InvoiceLineResponse g : invoice.governmentFeeLines()) {
                lines.add(String.format("%s | Amount: Rs. %s", safe(g.description()), safe(g.lineTotal())));
            }
            lines.add("Govt Fee Total: Rs. " + safe(invoice.governmentFeeTotal()));
        }

        lines.add("----------------------------------------------------------------------");
        lines.add("GRAND TOTAL:    Rs. " + safe(invoice.grandTotal()));
        lines.add("Paid Amount:    Rs. " + safe(invoice.paidAmount()));
        lines.add("Due Amount:     Rs. " + safe(invoice.dueAmount()));
        if (invoice.cancelReason() != null && !invoice.cancelReason().isBlank()) {
            lines.add("CANCELLED REASON: " + invoice.cancelReason());
        }
        return buildPdf(lines);
    }

    public byte[] generateReceiptPdf(ReceiptResponse receipt) {
        List<String> lines = new ArrayList<>();
        String heading = receipt.entryType().name().equals("REFUND") ? "REFUND RECEIPT" : "PAYMENT RECEIPT";
        lines.add(heading + " - " + safe(receipt.schoolName()));
        if (receipt.schoolAddress() != null && !receipt.schoolAddress().isBlank()) {
            lines.add(receipt.schoolAddress());
        }
        if (receipt.schoolGstin() != null && !receipt.schoolGstin().isBlank()) {
            lines.add("GSTIN: " + receipt.schoolGstin());
        }
        lines.add("----------------------------------------------------------------------");
        lines.add("Receipt No: " + safe(receipt.receiptNo()));
        lines.add("Invoice No: " + safe(receipt.invoiceNo()));
        lines.add("Learner:    " + safe(receipt.learnerName()));
        lines.add("Paid At:    " + safe(receipt.paidAt()));
        lines.add("Mode:       " + safe(receipt.mode())
                + (receipt.referenceNo() != null ? "  |  Ref: " + receipt.referenceNo() : ""));
        lines.add("Amount:     Rs. " + safe(receipt.amount()));
        if (receipt.note() != null && !receipt.note().isBlank()) {
            lines.add("Note:       " + receipt.note());
        }
        lines.add("----------------------------------------------------------------------");
        lines.add("Invoice Grand Total: Rs. " + safe(receipt.invoiceGrandTotal()));
        lines.add("Total Paid on Bill:  Rs. " + safe(receipt.invoicePaidTotal()));
        lines.add("Remaining Due:       Rs. " + safe(receipt.invoiceDueRemaining()));
        lines.add("Received By:         " + safe(receipt.receivedByEmail()));
        return buildPdf(lines);
    }

    public byte[] generateReportPdf(ReportResponse report) {
        List<String> lines = new ArrayList<>();
        lines.add(safe(report.title()));
        lines.add("Type: " + safe(report.reportType())
                + "  |  Period: " + safe(report.periodFrom()) + " to " + safe(report.periodTo()));
        lines.add("Generated At: " + safe(report.generatedAt()));
        lines.add("----------------------------------------------------------------------");
        if (report.summary() != null && !report.summary().isEmpty()) {
            lines.add("SUMMARY");
            for (Map.Entry<String, Object> entry : report.summary().entrySet()) {
                lines.add("  " + entry.getKey() + ": " + safe(entry.getValue()));
            }
            lines.add("----------------------------------------------------------------------");
        }
        if (report.columns() != null && !report.columns().isEmpty()) {
            lines.add(String.join(" | ", report.columns()));
            lines.add("----------------------------------------------------------------------");
            for (List<String> row : report.rows()) {
                lines.add(String.join(" | ", row.stream().map(SimplePdfWriter::safe).toList()));
            }
        }
        return buildPdf(lines);
    }

    private byte[] buildPdf(List<String> rawLines) {
        // Wrap long lines and paginate
        List<List<String>> pages = new ArrayList<>();
        List<String> currentPage = new ArrayList<>();
        int maxLinesPerPage = (START_Y - MIN_Y) / LINE_HEIGHT;
        for (String line : rawLines) {
            for (String wrapped : wrap(line, 92)) {
                if (currentPage.size() >= maxLinesPerPage) {
                    pages.add(currentPage);
                    currentPage = new ArrayList<>();
                }
                currentPage.add(wrapped);
            }
        }
        if (currentPage.isEmpty() || !pages.contains(currentPage)) {
            pages.add(currentPage);
        }

        // Object layout:
        // 1: Catalog
        // 2: Pages
        // 3: Font (Helvetica)
        // For each page i: content stream = 4 + 2*i, page dict = 5 + 2*i
        List<byte[]> objects = new ArrayList<>();
        StringBuilder kids = new StringBuilder();
        for (int i = 0; i < pages.size(); i++) {
            int pageObjNum = 5 + 2 * i;
            kids.append(pageObjNum).append(" 0 R ");
        }

        objects.add("<< /Type /Catalog /Pages 2 0 R >>".getBytes(StandardCharsets.ISO_8859_1));
        objects.add(("<< /Type /Pages /Kids [ " + kids + "] /Count " + pages.size() + " >>")
                .getBytes(StandardCharsets.ISO_8859_1));
        objects.add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>".getBytes(StandardCharsets.ISO_8859_1));

        for (int i = 0; i < pages.size(); i++) {
            List<String> pageLines = pages.get(i);
            StringBuilder stream = new StringBuilder();
            stream.append("BT\n/F1 9 Tf\n").append(MARGIN_X).append(" ").append(START_Y).append(" Td\n")
                    .append(LINE_HEIGHT).append(" TL\n");
            for (String line : pageLines) {
                stream.append("(").append(escapePdf(line)).append(") Tj T*\n");
            }
            stream.append("ET\n");
            byte[] streamBytes = stream.toString().getBytes(StandardCharsets.ISO_8859_1);
            String contentHeader = "<< /Length " + streamBytes.length + " >>\nstream\n";
            String contentFooter = "endstream";
            ByteArrayOutputStream contentObj = new ByteArrayOutputStream();
            contentObj.writeBytes(contentHeader.getBytes(StandardCharsets.ISO_8859_1));
            contentObj.writeBytes(streamBytes);
            contentObj.writeBytes(contentFooter.getBytes(StandardCharsets.ISO_8859_1));
            objects.add(contentObj.toByteArray());

            int contentObjNum = 4 + 2 * i;
            String pageDict = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PAGE_WIDTH + " " + PAGE_HEIGHT
                    + "] /Resources << /Font << /F1 3 0 R >> >> /Contents " + contentObjNum + " 0 R >>";
            objects.add(pageDict.getBytes(StandardCharsets.ISO_8859_1));
        }

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.writeBytes("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        List<Integer> offsets = new ArrayList<>();
        offsets.add(0);

        for (int i = 0; i < objects.size(); i++) {
            offsets.add(out.size());
            out.writeBytes(((i + 1) + " 0 obj\n").getBytes(StandardCharsets.ISO_8859_1));
            out.writeBytes(objects.get(i));
            out.writeBytes("\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        }

        int xrefOffset = out.size();
        out.writeBytes(("xref\n0 " + (objects.size() + 1) + "\n").getBytes(StandardCharsets.ISO_8859_1));
        out.writeBytes("0000000000 65535 f \n".getBytes(StandardCharsets.ISO_8859_1));
        for (int i = 1; i <= objects.size(); i++) {
            out.writeBytes(String.format("%010d 00000 n \n", offsets.get(i)).getBytes(StandardCharsets.ISO_8859_1));
        }
        out.writeBytes(("trailer\n<< /Size " + (objects.size() + 1) + " /Root 1 0 R >>\nstartxref\n"
                + xrefOffset + "\n%%EOF\n").getBytes(StandardCharsets.ISO_8859_1));
        return out.toByteArray();
    }

    private static List<String> wrap(String text, int maxLen) {
        String clean = safe(text).replace('\r', ' ').replace('\n', ' ');
        if (clean.length() <= maxLen) {
            return List.of(clean);
        }
        List<String> parts = new ArrayList<>();
        int idx = 0;
        while (idx < clean.length()) {
            int end = Math.min(idx + maxLen, clean.length());
            parts.add(clean.substring(idx, end));
            idx = end;
        }
        return parts;
    }

    private static String escapePdf(String value) {
        StringBuilder sb = new StringBuilder(value.length());
        for (char c : value.toCharArray()) {
            if (c == '\\' || c == '(' || c == ')') {
                sb.append('\\').append(c);
            } else if (c >= 32 && c <= 126) {
                sb.append(c);
            } else {
                sb.append('?');
            }
        }
        return sb.toString();
    }

    private static String safe(Object value) {
        return value == null ? "" : value.toString();
    }
}
