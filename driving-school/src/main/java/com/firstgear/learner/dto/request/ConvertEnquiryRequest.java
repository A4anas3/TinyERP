package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

public record ConvertEnquiryRequest(
        LocalDate dateOfBirth,
        @Email @Size(max = 150) String email,
        @Size(max = 30) String gender,
        @Size(max = 300) String address,
        @Size(max = 120) String parentName,
        @Pattern(regexp = "^$|^[0-9+\\-() ]{7,20}$", message = "Invalid parent phone number") String parentPhone,
        @Email @Size(max = 150) String parentEmail,
        Boolean parentCanView,
        UUID existingLearnerId,
        Set<UUID> reviewedLearnerIds,
        Long enquiryVersion
) {
    public ConvertEnquiryRequest(LocalDate dateOfBirth, String email, String gender, String address,
                                 String parentName, String parentPhone, String parentEmail, Boolean parentCanView) {
        this(dateOfBirth, email, gender, address, parentName, parentPhone, parentEmail, parentCanView,
                null, null, null);
    }

    public ConvertEnquiryRequest(LocalDate dateOfBirth,
                                 String gender,
                                 String address,
                                 String parentName,
                                 String parentPhone,
                                 String parentEmail,
                                 Boolean parentCanView) {
        this(dateOfBirth, null, gender, address, parentName, parentPhone, parentEmail, parentCanView);
    }
}
