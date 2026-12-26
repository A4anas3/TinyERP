package com.firstgear.learner.repository;

import com.firstgear.learner.entity.Course;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CourseRepository extends JpaRepository<Course, UUID> {
    Optional<Course> findByCode(String code);
    boolean existsByCode(String code);
    List<Course> findAllByOrderByActiveDescCodeAsc();
    List<Course> findByActiveTrueOrderByCodeAsc();
}
