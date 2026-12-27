package com.firstgear.training.progress.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.training.progress.dto.request.CreateSkillRequest;
import com.firstgear.training.progress.dto.request.UpdateSkillRequest;
import com.firstgear.training.progress.dto.response.SkillResponse;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Skill;
import com.firstgear.training.progress.repository.SkillRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class SkillService {

    private static final Set<String> ALLOWED_SORTS = Set.of("sortOrder", "name", "code", "vehicleType", "active");
    private static final Sort DEFAULT_SORT = Sort.by(
            Sort.Order.asc("vehicleType"), Sort.Order.asc("sortOrder"), Sort.Order.asc("name"));

    private final SkillRepository skillRepository;

    public SkillService(SkillRepository skillRepository) {
        this.skillRepository = skillRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<SkillResponse> list(ProgressVehicleType vehicleType, Boolean active, String q, Pageable pageable) {
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_SORTS, DEFAULT_SORT);
        Specification<Skill> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (vehicleType != null) {
                predicates.add(cb.equal(root.get("vehicleType"), vehicleType));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        spec = spec.and(ProgressSupport.textSearch(q, "name", "code"));
        Page<SkillResponse> page = skillRepository.findAll(spec, safe).map(SkillService::toResponse);
        return PageResponse.from(page);
    }

    @Transactional
    public SkillResponse create(CreateSkillRequest request) {
        String code = request.code().trim();
        if (skillRepository.findByVehicleTypeAndCode(request.vehicleType(), code).isPresent()) {
            throw new ConflictException("SKILL_EXISTS",
                    "Skill code already exists for " + request.vehicleType() + ": " + code);
        }
        Skill skill = new Skill();
        skill.setCode(code);
        skill.setName(request.name().trim());
        skill.setVehicleType(request.vehicleType());
        skill.setSortOrder(request.sortOrder());
        skill.setActive(true);
        return toResponse(skillRepository.saveAndFlush(skill));
    }

    @Transactional
    public SkillResponse update(UUID id, UpdateSkillRequest request) {
        Skill skill = skillRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SKILL_NOT_FOUND", "Skill not found."));
        if (!skill.getVersion().equals(request.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Skill was modified by someone else. Refresh and retry.");
        }
        if (request.name() != null && !request.name().isBlank()) {
            skill.setName(request.name().trim());
        }
        if (request.sortOrder() != null) {
            skill.setSortOrder(request.sortOrder());
        }
        if (request.active() != null) {
            skill.setActive(request.active());
        }
        return toResponse(skillRepository.saveAndFlush(skill));
    }

    public static SkillResponse toResponse(Skill s) {
        return new SkillResponse(
                s.getId(), s.getCode(), s.getName(), s.getVehicleType(), s.getSortOrder(), s.isActive(), s.getVersion());
    }
}
