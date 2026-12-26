package com.firstgear.training.progress.repository;

import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Skill;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SkillRepository extends JpaRepository<Skill, UUID>, JpaSpecificationExecutor<Skill> {

    Optional<Skill> findByVehicleTypeAndCode(ProgressVehicleType vehicleType, String code);

    List<Skill> findByVehicleTypeAndActiveTrueOrderBySortOrderAscNameAsc(ProgressVehicleType vehicleType);

    List<Skill> findByVehicleTypeOrderBySortOrderAscNameAsc(ProgressVehicleType vehicleType);

    List<Skill> findByVehicleTypeAndCodeIn(ProgressVehicleType vehicleType, List<String> codes);
}
