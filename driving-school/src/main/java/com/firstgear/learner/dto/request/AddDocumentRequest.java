package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.DocumentType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AddDocumentRequest(
        @NotNull DocumentType docType,
        @Size(max = 4, message = "Store only the last 4 characters of an ID number")
        @Pattern(regexp = "^$|^[A-Za-z0-9]{1,4}$", message = "idLastFour must contain up to 4 alphanumeric characters")
        String idLastFour,
        @NotBlank @Size(max = 500) String filePath,
        @NotBlank @Size(max = 255) String fileName,
        @NotBlank @Size(max = 100) String mimeType
) {
}
