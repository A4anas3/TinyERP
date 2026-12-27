package com.firstgear.finance.repository;

import com.firstgear.finance.entity.Payroll;
import com.firstgear.finance.entity.PayrollStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PayrollRepository extends JpaRepository<Payroll, UUID> {

    Optional<Payroll> findByInstructorIdAndMonth(UUID instructorId, LocalDate month);

    List<Payroll> findByMonthOrderByInstructorNameAsc(LocalDate month);

    @Query("""
            select p from Payroll p
            where (:instructorId is null or p.instructorId = :instructorId)
              and (:status is null or p.status = :status)
              and (:q = '' or locate(lower(:q), lower(p.instructorName)) > 0
                          or locate(lower(:q), lower(p.paymentRef)) > 0)
            order by p.month desc, p.instructorName, p.id
            """)
    Page<Payroll> history(UUID instructorId, PayrollStatus status, String q, Pageable pageable);

    List<Payroll> findByMonthBetweenOrderByMonthAscInstructorNameAsc(LocalDate fromMonth, LocalDate toMonth);
}
