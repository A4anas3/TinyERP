package com.firstgear.fleet.mapper;

import com.firstgear.fleet.dto.response.VehicleDocumentResponse;
import com.firstgear.fleet.entity.VehicleDocument;
import org.springframework.stereotype.Component;

@Component
public class VehicleDocumentMapper {

    public VehicleDocumentResponse toResponse(VehicleDocument doc) {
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
            doc.getFilePath(),
            doc.getIsCurrent(),
            doc.getCreatedAt(),
            doc.getUpdatedAt(),
            doc.getVersion()
        );
    }
}
