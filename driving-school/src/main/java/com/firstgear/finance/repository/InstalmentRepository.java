package com.firstgear.finance.repository;

import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface InstalmentRepository extends JpaRepository<Instalment, UUID> {

    List<Instalment> findByInvoiceIdOrderByInstalmentNoAsc(UUID invoiceId);

    List<Instalment> findByLearnerIdAndStatusInOrderByDueOnAscInstalmentNoAsc(
            UUID learnerId,
            List<InstalmentStatus> statuses
    );

    List<Instalment> findByStatusInAndDueOnIsNotNull(List<InstalmentStatus> statuses);

    List<Instalment> findByStatusInAndDueOnLessThanEqual(List<InstalmentStatus> statuses, LocalDate date);

    void deleteByInvoiceId(UUID invoiceId);

    @Modifying
    @Query("""
            UPDATE Instalment i
            SET i.learnerName = :learnerName,
                i.learnerPhone = :learnerPhone,
                i.updatedAt = CURRENT_TIMESTAMP
            WHERE i.learnerId = :learnerId
              AND i.status IN :openStatuses
            """)
    int updateContactOnOpenInstalments(
            @Param("learnerId") UUID learnerId,
            @Param("learnerName") String learnerName,
            @Param("learnerPhone") String learnerPhone,
            @Param("openStatuses") List<InstalmentStatus> openStatuses
    );

    @Modifying
    @Query("""
            UPDATE Instalment i
            SET i.status = com.firstgear.finance.entity.InstalmentStatus.CANCELLED,
                i.updatedAt = CURRENT_TIMESTAMP
            WHERE i.invoiceId = :invoiceId
            """)
    int cancelAllByInvoiceId(@Param("invoiceId") UUID invoiceId);
}
