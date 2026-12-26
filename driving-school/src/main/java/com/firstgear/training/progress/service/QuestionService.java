package com.firstgear.training.progress.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.training.progress.dto.request.CreateQuestionRequest;
import com.firstgear.training.progress.dto.request.UpdateQuestionRequest;
import com.firstgear.training.progress.dto.response.QuestionResponse;
import com.firstgear.training.progress.entity.Question;
import com.firstgear.training.progress.entity.QuestionTopic;
import com.firstgear.training.progress.entity.QuestionVehicleType;
import com.firstgear.training.progress.repository.QuestionRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class QuestionService {

    private static final Set<String> ALLOWED_SORTS = Set.of("code", "topic", "vehicleType", "active", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Order.asc("code"));

    private final QuestionRepository questionRepository;

    public QuestionService(QuestionRepository questionRepository) {
        this.questionRepository = questionRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<QuestionResponse> list(QuestionVehicleType vehicleType,
                                               QuestionTopic topic,
                                               Boolean active,
                                               String q,
                                               Pageable pageable) {
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_SORTS, DEFAULT_SORT);
        Specification<Question> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (vehicleType != null) {
                predicates.add(cb.equal(root.get("vehicleType"), vehicleType));
            }
            if (topic != null) {
                predicates.add(cb.equal(root.get("topic"), topic));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (q != null && !q.isBlank()) {
                String pattern = "%" + ProgressSupport.escapeLike(q.trim().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("questionText")), pattern, '\\'),
                        cb.like(cb.lower(root.get("code")), pattern, '\\')
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<QuestionResponse> page = questionRepository.findAll(spec, safe).map(QuestionService::toResponse);
        return PageResponse.from(page);
    }

    @Transactional
    public QuestionResponse create(CreateQuestionRequest request) {
        String code = request.code().trim();
        if (questionRepository.existsByCode(code)) {
            throw new ConflictException("QUESTION_EXISTS", "Question code already exists: " + code);
        }
        String opt3 = trimOrNull(request.option3());
        String opt4 = trimOrNull(request.option4());
        validateCorrectOption(request.correctOption(), opt3, opt4);

        Question question = new Question();
        question.setCode(code);
        question.setVehicleType(request.vehicleType());
        question.setTopic(request.topic());
        question.setQuestionText(request.questionText().trim());
        question.setPicturePath(trimOrNull(request.picturePath()));
        question.setOption1(request.option1().trim());
        question.setOption2(request.option2().trim());
        question.setOption3(opt3);
        question.setOption4(opt4);
        question.setCorrectOption(request.correctOption());
        question.setExplanation(trimOrNull(request.explanation()));
        question.setActive(true);
        return toResponse(questionRepository.saveAndFlush(question));
    }

    @Transactional
    public QuestionResponse update(UUID id, UpdateQuestionRequest request) {
        Question question = questionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("QUESTION_NOT_FOUND", "Question not found."));
        if (!question.getVersion().equals(request.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Question was modified by someone else. Refresh and retry.");
        }
        if (request.vehicleType() != null) {
            question.setVehicleType(request.vehicleType());
        }
        if (request.topic() != null) {
            question.setTopic(request.topic());
        }
        if (request.questionText() != null && !request.questionText().isBlank()) {
            question.setQuestionText(request.questionText().trim());
        }
        if (request.picturePath() != null) {
            question.setPicturePath(trimOrNull(request.picturePath()));
        }
        if (request.option1() != null && !request.option1().isBlank()) {
            question.setOption1(request.option1().trim());
        }
        if (request.option2() != null && !request.option2().isBlank()) {
            question.setOption2(request.option2().trim());
        }
        if (request.option3() != null) {
            question.setOption3(trimOrNull(request.option3()));
        }
        if (request.option4() != null) {
            question.setOption4(trimOrNull(request.option4()));
        }
        if (request.correctOption() != null) {
            question.setCorrectOption(request.correctOption());
        }
        if (request.explanation() != null) {
            question.setExplanation(trimOrNull(request.explanation()));
        }
        if (request.active() != null) {
            question.setActive(request.active());
        }
        validateCorrectOption(question.getCorrectOption(), question.getOption3(), question.getOption4());
        return toResponse(questionRepository.saveAndFlush(question));
    }

    private static void validateCorrectOption(int correctOption, String option3, String option4) {
        if (correctOption == 3 && option3 == null) {
            throw new BadRequestException("INVALID_CORRECT_OPTION", "correctOption is 3 but option3 is empty.");
        }
        if (correctOption == 4 && option4 == null) {
            throw new BadRequestException("INVALID_CORRECT_OPTION", "correctOption is 4 but option4 is empty.");
        }
    }

    private static String trimOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private static QuestionResponse toResponse(Question q) {
        return new QuestionResponse(
                q.getId(), q.getCode(), q.getVehicleType(), q.getTopic(), q.getQuestionText(), q.getPicturePath(),
                q.getOption1(), q.getOption2(), q.getOption3(), q.getOption4(),
                q.getCorrectOption(), q.getExplanation(), q.isActive(), q.getVersion()
        );
    }
}
