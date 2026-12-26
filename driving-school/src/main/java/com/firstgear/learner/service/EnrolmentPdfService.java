package com.firstgear.learner.service;

import com.firstgear.learner.entity.Enrolment;
import com.lowagie.text.Document;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Generates a PDF copy of a signed enrolment form using OpenPDF.
 */
@Service
public class EnrolmentPdfService {

    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm z")
            .withZone(ZoneId.of("Asia/Kolkata"));

    public byte[] generateSignedFormPdf(Enrolment e, String schoolName, String schoolAddress, byte[] signatureBytes) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document();
            PdfWriter.getInstance(doc, out);
            doc.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16);
            Font headingFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11);
            Font bodyFont = FontFactory.getFont(FontFactory.HELVETICA, 10);

            String header = (schoolName == null || schoolName.isBlank()) ? "FirstGear Driving School" : schoolName;
            doc.add(new Paragraph(header, titleFont));
            if (schoolAddress != null && !schoolAddress.isBlank()) {
                doc.add(new Paragraph(schoolAddress, bodyFont));
            }
            doc.add(new Paragraph(" "));
            doc.add(new Paragraph("Signed Enrolment Form: " + e.getEnrolmentNo(), headingFont));
            doc.add(new Paragraph("Form Version: " + safe(e.getFormVersion()), bodyFont));
            doc.add(new Paragraph(" "));

            doc.add(new Paragraph("Learner Details", headingFont));
            doc.add(new Paragraph("Name: " + safe(e.getLearnerName()), bodyFont));
            doc.add(new Paragraph("Phone: " + safe(e.getLearnerPhone()), bodyFont));
            doc.add(new Paragraph(" "));

            doc.add(new Paragraph("Course Details", headingFont));
            doc.add(new Paragraph("Course: " + safe(e.getCourseName()) + " (" + e.getCourseCode() + ")", bodyFont));
            doc.add(new Paragraph("Vehicle Type: " + e.getVehicleType(), bodyFont));
            doc.add(new Paragraph("Lessons: " + e.getLessonsCount() + " x " + e.getLessonMinutes() + " min", bodyFont));
            doc.add(new Paragraph("Simulator Sessions: " + e.getSimulatorSessions(), bodyFont));
            doc.add(new Paragraph("Includes Licence Help: " + yesNo(e.getIncludesLicenceHelp()), bodyFont));
            doc.add(new Paragraph("Includes Test-Day Car: " + yesNo(e.getIncludesTestCar()), bodyFont));
            doc.add(new Paragraph("List Price: INR " + e.getListPrice(), bodyFont));
            doc.add(new Paragraph("Discount: INR " + e.getDiscountAmount(), bodyFont));
            doc.add(new Paragraph("Agreed Price: INR " + e.getAgreedPrice(), bodyFont));
            doc.add(new Paragraph(" "));

            doc.add(new Paragraph("Declaration & Signature", headingFont));
            doc.add(new Paragraph("Signed By: " + safe(e.getSignedByName()), bodyFont));
            doc.add(new Paragraph("Signed At: " + (e.getSignedAt() == null ? "-" : TS_FMT.format(e.getSignedAt())), bodyFont));
            doc.add(new Paragraph("Signer IP: " + safe(e.getSignedIp()), bodyFont));
            if (signatureBytes != null && signatureBytes.length > 0) {
                try {
                    Image sig = Image.getInstance(signatureBytes);
                    sig.scaleToFit(220, 80);
                    doc.add(sig);
                } catch (Exception ignored) {
                    doc.add(new Paragraph("[Signature image attached in private storage]", bodyFont));
                }
            }

            doc.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate signed enrolment PDF", ex);
        }
    }

    private String safe(String s) {
        return s == null ? "-" : s;
    }

    private String yesNo(Boolean b) {
        return Boolean.TRUE.equals(b) ? "Yes" : "No";
    }
}
