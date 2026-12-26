package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.LicenceHandledBy;
import com.firstgear.learner.entity.LicenceStage;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateLicenceCaseRequest(
        LicenceHandledBy handledBy,
        LicenceStage stage,
        @Size(max = 80) String llApplicationNo,
        @Size(max = 80) String llNumber,
        LocalDate llIssuedOn,
        LocalDate llExpiresOn,
        @Size(max = 80) String dlNumber,
        LocalDate dlIssuedOn,
        @Size(max = 500) String note,
        @NotNull Long version
) {
}
