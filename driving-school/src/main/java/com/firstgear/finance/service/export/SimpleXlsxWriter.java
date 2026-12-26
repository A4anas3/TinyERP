package com.firstgear.finance.service.export;

import com.firstgear.finance.dto.response.ReportResponse;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Dependency-free OOXML (.xlsx) and CSV exporter for finance reports.
 * Produces valid .xlsx archives readable by Excel, LibreOffice Calc, and Google Sheets.
 */
@Component
public class SimpleXlsxWriter {

    public byte[] generateCsv(ReportResponse report) {
        StringBuilder sb = new StringBuilder();
        sb.append(csvRow(report.columns())).append('\n');
        for (List<String> row : report.rows()) {
            sb.append(csvRow(row)).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    public byte[] generateXlsx(ReportResponse report) {
        String sheetXml = buildSheetXml(report.title(), report.columns(), report.rows());
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            writeEntry(zos, "[Content_Types].xml", CONTENT_TYPES_XML);
            writeEntry(zos, "_rels/.rels", ROOT_RELS_XML);
            writeEntry(zos, "xl/workbook.xml", WORKBOOK_XML);
            writeEntry(zos, "xl/_rels/workbook.xml.rels", WORKBOOK_RELS_XML);
            writeEntry(zos, "xl/styles.xml", STYLES_XML);
            writeEntry(zos, "xl/worksheets/sheet1.xml", sheetXml);
        } catch (IOException ex) {
            throw new UncheckedIOException("Failed to build XLSX report", ex);
        }
        return baos.toByteArray();
    }

    private String buildSheetXml(String title, List<String> columns, List<List<String>> rows) {
        StringBuilder xml = new StringBuilder();
        xml.append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>")
                .append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">")
                .append("<sheetData>");

        int rowIdx = 1;
        xml.append("<row r=\"").append(rowIdx).append("\">")
                .append(inlineStringCell(colRef(0, rowIdx), title == null ? "Report" : title, true))
                .append("</row>");
        rowIdx += 2;

        if (columns != null && !columns.isEmpty()) {
            xml.append("<row r=\"").append(rowIdx).append("\">");
            for (int c = 0; c < columns.size(); c++) {
                xml.append(inlineStringCell(colRef(c, rowIdx), columns.get(c), true));
            }
            xml.append("</row>");
            rowIdx++;
        }

        if (rows != null) {
            for (List<String> row : rows) {
                xml.append("<row r=\"").append(rowIdx).append("\">");
                for (int c = 0; c < row.size(); c++) {
                    String val = row.get(c) == null ? "" : row.get(c);
                    if (isPlainNumber(val)) {
                        xml.append("<c r=\"").append(colRef(c, rowIdx)).append("\"><v>")
                                .append(val).append("</v></c>");
                    } else {
                        xml.append(inlineStringCell(colRef(c, rowIdx), val, false));
                    }
                }
                xml.append("</row>");
                rowIdx++;
            }
        }

        xml.append("</sheetData></worksheet>");
        return xml.toString();
    }

    private static String inlineStringCell(String ref, String value, boolean bold) {
        String style = bold ? " s=\"1\"" : "";
        return "<c r=\"" + ref + "\"" + style + " t=\"inlineStr\"><is><t>"
                + escapeXml(value) + "</t></is></c>";
    }

    private static String colRef(int colIndex, int rowNum) {
        StringBuilder col = new StringBuilder();
        int idx = colIndex;
        while (idx >= 0) {
            col.insert(0, (char) ('A' + (idx % 26)));
            idx = (idx / 26) - 1;
        }
        return col.append(rowNum).toString();
    }

    private static boolean isPlainNumber(String s) {
        return s.matches("-?\\d+(\\.\\d{1,4})?");
    }

    private static String escapeXml(String s) {
        if (s == null) {
            return "";
        }
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }

    private static String csvRow(List<String> cells) {
        if (cells == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < cells.size(); i++) {
            if (i > 0) {
                sb.append(',');
            }
            String val = cells.get(i) == null ? "" : cells.get(i);
            if (val.contains(",") || val.contains("\"") || val.contains("\n") || val.contains("\r")) {
                sb.append('"').append(val.replace("\"", "\"\"")).append('"');
            } else {
                sb.append(val);
            }
        }
        return sb.toString();
    }

    private static void writeEntry(ZipOutputStream zos, String name, String content) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(content.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }

    private static final String CONTENT_TYPES_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
              <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
              <Default Extension="xml" ContentType="application/xml"/>
              <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
              <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
              <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
            </Types>
            """;

    private static final String ROOT_RELS_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
              <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
            </Relationships>
            """;

    private static final String WORKBOOK_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
                      xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
              <sheets>
                <sheet name="Report" sheetId="1" r:id="rId1"/>
              </sheets>
            </workbook>
            """;

    private static final String WORKBOOK_RELS_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
              <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
              <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
            </Relationships>
            """;

    private static final String STYLES_XML = """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
              <fonts count="2">
                <font><sz val="11"/><name val="Calibri"/></font>
                <font><b/><sz val="11"/><name val="Calibri"/></font>
              </fonts>
              <fills count="2">
                <fill><patternFill patternType="none"/></fill>
                <fill><patternFill patternType="gray125"/></fill>
              </fills>
              <borders count="1">
                <border><left/><right/><top/><bottom/><diagonal/></border>
              </borders>
              <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
              <cellXfs count="2">
                <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
                <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
              </cellXfs>
            </styleSheet>
            """;
}
