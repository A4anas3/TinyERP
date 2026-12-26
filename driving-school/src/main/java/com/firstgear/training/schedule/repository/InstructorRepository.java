package com.firstgear.training.schedule.repository;

import com.firstgear.training.schedule.entity.Instructor;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstructorRepository extends JpaRepository<Instructor, UUID> {

    @Query("SELECT i FROM Instructor i WHERE lower(i.email) = lower(:email)")
    Optional<Instructor> findByEmailIgnoreCase(@Param("email") String email);

    boolean existsByCode(String code);

    @Query("SELECT COUNT(i) > 0 FROM Instructor i WHERE lower(i.email) = lower(:email)")
    boolean existsByEmailIgnoreCase(@Param("email") String email);

    @Query("SELECT COUNT(i) > 0 FROM Instructor i WHERE lower(i.email) = lower(:email) AND i.id <> :excludeId")
    boolean existsByEmailIgnoreCaseAndIdNot(@Param("email") String email, @Param("excludeId") UUID excludeId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Instructor i WHERE i.id = :id")
    Optional<Instructor> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Instructor i WHERE i.id IN :ids ORDER BY i.id")
    List<Instructor> findAllByIdInForUpdate(@Param("ids") List<UUID> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Instructor i WHERE i.active = true ORDER BY i.id")
    List<Instructor> findAllActiveForUpdate();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT i FROM Instructor i
            WHERE i.active = true
              AND ((:car = true AND i.canTeachCar = true) OR (:car = false AND i.canTeachScooter = true))
            ORDER BY i.id
            """)
    List<Instructor> findActiveForVehicleTypeForUpdate(@Param("car") boolean car);

    List<Instructor> findByActiveTrueOrderByCodeAsc();

    @Query("""
            SELECT i FROM Instructor i
            WHERE (:filterActive = false OR i.active = :active)
              AND (cast(:q as String) IS NULL OR cast(:q as String) = ''
                   OR lower(i.fullName) LIKE lower(concat('%', cast(:q as String), '%'))
                   OR lower(i.code) LIKE lower(concat('%', cast(:q as String), '%'))
                   OR lower(i.phone) LIKE lower(concat('%', cast(:q as String), '%'))
                   OR lower(i.email) LIKE lower(concat('%', cast(:q as String), '%')))
            """)
    Page<Instructor> search(
            @Param("filterActive") boolean filterActive,
            @Param("active") boolean active,
            @Param("q") String q,
            Pageable pageable
    );
}
