package com.firstgear.fleet.repository;

import com.firstgear.fleet.entity.VehicleDocType;
import com.firstgear.fleet.entity.VehicleDocument;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VehicleDocumentRepository extends JpaRepository<VehicleDocument, UUID> {

    @Query("""
        SELECT d FROM VehicleDocument d
        WHERE d.vehicleId = :vehicleId
          AND (:docType IS NULL OR d.docType = :docType)
          AND (:currentOnly = false OR d.isCurrent = true)
        ORDER BY d.isCurrent DESC, d.expiresOn ASC NULLS LAST, d.createdAt DESC
        """)
    Page<VehicleDocument> findFiltered(
        @Param("vehicleId") UUID vehicleId,
        @Param("docType") VehicleDocType docType,
        @Param("currentOnly") boolean currentOnly,
        Pageable pageable
    );

    Optional<VehicleDocument> findByIdAndVehicleId(UUID id, UUID vehicleId);

    List<VehicleDocument> findByVehicleIdAndIsCurrentTrue(UUID vehicleId);

    Optional<VehicleDocument> findFirstByVehicleIdAndDocTypeAndIsCurrentTrue(UUID vehicleId, VehicleDocType docType);

    Optional<VehicleDocument> findFirstByVehicleIdAndDocTypeAndIdNotOrderByExpiresOnDescCreatedAtDesc(
        UUID vehicleId,
        VehicleDocType docType,
        UUID excludedId
    );

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query("""
        UPDATE VehicleDocument d
        SET d.isCurrent = false
        WHERE d.vehicleId = :vehicleId
          AND d.docType = :docType
          AND d.isCurrent = true
        """)
    int markPreviousNotCurrent(
        @Param("vehicleId") UUID vehicleId,
        @Param("docType") VehicleDocType docType
    );

    @Query("""
        SELECT d FROM VehicleDocument d
        WHERE d.isCurrent = true
          AND d.expiresOn IS NOT NULL
          AND d.expiresOn <= :threshold
        ORDER BY d.expiresOn ASC
        """)
    List<VehicleDocument> findCurrentExpiringOnOrBefore(@Param("threshold") LocalDate threshold);

    @Query("""
        SELECT COUNT(d) FROM VehicleDocument d
        WHERE d.isCurrent = true
          AND d.expiresOn IS NOT NULL
          AND d.expiresOn < :today
        """)
    long countExpiredCurrent(@Param("today") LocalDate today);

    @Query("""
        SELECT COUNT(d) FROM VehicleDocument d
        WHERE d.isCurrent = true
          AND d.expiresOn IS NOT NULL
          AND d.expiresOn >= :today
          AND d.expiresOn <= :threshold
        """)
    long countCurrentExpiringBetween(
        @Param("today") LocalDate today,
        @Param("threshold") LocalDate threshold
    );
}
