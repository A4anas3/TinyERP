package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.Question;
import com.firstgear.training.progress.entity.QuestionVehicleType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionRepository extends JpaRepository<Question, UUID>, JpaSpecificationExecutor<Question> {

    Optional<Question> findByCode(String code);

    boolean existsByCode(String code);

    @Query("""
            SELECT q FROM Question q
            WHERE q.active = true
              AND q.vehicleType IN :vehicleTypes
            """)
    List<Question> findActiveForVehicleTypes(@Param("vehicleTypes") Collection<QuestionVehicleType> vehicleTypes);
}
