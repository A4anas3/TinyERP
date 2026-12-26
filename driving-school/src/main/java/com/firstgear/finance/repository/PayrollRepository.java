package com.firstgear.finance.repository;

import com.firstgear.finance.entity.Payroll;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PayrollRepository extends JpaRepository<Payroll, UUID> {

    Optional<Payroll> findByInstructorIdAndMonth(UUID instructorId, LocalDate month);

    List<Payroll> findByMonthOrderByInstructorNameAsc(LocalDate month);

    List<Payroll> findByMonthBetweenOrderByMonthAscInstructorNameAsc(LocalDate fromMonth, LocalDate toMonth);
}
