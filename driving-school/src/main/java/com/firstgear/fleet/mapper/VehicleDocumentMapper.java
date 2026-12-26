package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.VehicleDocumentResponse;
import com.firstgear.fleet.entity.VehicleDocument;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class VehicleDocumentMapper {

    private final FleetFileUrls fileUrls;

    public VehicleDocumentResponse toResponse(VehicleDocument doc) {
        FleetFileUrls.SignedLink file = fileUrls.sign(doc.getFilePath());
        return new VehicleDocumentResponse(
            doc.getId(),
            doc.getVehicleId(),
            doc.getVehicleCode(),
            doc.getRegistrationNo(),
            doc.getDocType(),
            doc.getDocumentNo(),
            doc.getIssuer(),
            doc.getIssuedOn(),
            doc.getExpiresOn(),
            doc.getCost(),
            file.url(),
            file.expiresAt(),
            doc.getIsCurrent(),
            doc.getCreatedAt(),
            doc.getUpdatedAt(),
            doc.getVersion()
        );
    }
}
