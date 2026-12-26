package com.firstgear.training.progress.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.SettingService;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.progress.dto.request.WriteLessonNoteRequest;
import com.firstgear.training.progress.dto.response.LessonNoteResponse;
import com.firstgear.training.progress.dto.response.MyLessonNoteResponse;
import com.firstgear.training.progress.entity.LearnerSkill;
import com.firstgear.training.progress.entity.LessonNote;
import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.LessonSkill;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Skill;
import com.firstgear.training.progress.repository.LearnerSkillRepository;
import com.firstgear.training.progress.repository.LessonNoteRepository;
import com.firstgear.training.progress.repository.LessonSkillRepository;
import com.firstgear.training.progress.repository.SkillRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class LessonNoteService {

    private static final Set<String> ALLOWED_NOTE_SORTS = Set.of("lessonOn", "lessonClosedAt", "lessonNo");
    private static final Sort DEFAULT_NOTE_SORT = Sort.by(Sort.Order.desc("lessonOn"), Sort.Order.desc("lessonClosedAt"));

    private final LessonNoteRepository lessonNoteRepository;
    private final LessonSkillRepository lessonSkillRepository;
    private final LearnerSkillRepository learnerSkillRepository;
    private final SkillRepository skillRepository;
    private final ProgressSupport support;
    private final CurrentUserProvider currentUserProvider;
    private final SettingService settingService;

    public LessonNoteService(LessonNoteRepository lessonNoteRepository,
                             LessonSkillRepository lessonSkillRepository,
                             LearnerSkillRepository learnerSkillRepository,
                             SkillRepository skillRepository,
                             ProgressSupport support,
                             CurrentUserProvider currentUserProvider,
                             SettingService settingService) {
        this.lessonNoteRepository = lessonNoteRepository;
        this.lessonSkillRepository = lessonSkillRepository;
        this.learnerSkillRepository = learnerSkillRepository;
        this.skillRepository = skillRepository;
        this.support = support;
        this.currentUserProvider = currentUserProvider;
        this.settingService = settingService;
    }

    @Transactional(readOnly = true)
    public LessonNoteResponse getNote(UUID lessonId) {
        CurrentUser user = currentUserProvider.require();
        if (!user.isStaffOrOwner() && !user.isInstructor()) {
            throw new ForbiddenException("FORBIDDEN", "Only staff or instructors can view this note.");
        }
        LessonNote note = lessonNoteRepository.findByLessonId(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("NOTE_NOT_FOUND", "Lesson note not found."));
        List<LessonSkill> skills = lessonSkillRepository.findByLessonNoteIdOrderBySkillNameAsc(note.getId());
        return toFullResponse(note, skills);
    }

    @Transactional
    public LessonNoteResponse writeNote(UUID lessonId, WriteLessonNoteRequest request) {
        CurrentUser user = currentUserProvider.require();
        if (!user.isStaffOrOwner() && !user.isInstructor()) {
            throw new ForbiddenException("FORBIDDEN", "Only staff or instructors can write lesson notes.");
        }

        LessonNote note = lessonNoteRepository.findByLessonId(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("NOTE_NOT_FOUND", "Lesson note not found."));

        if (!user.isStaffOrOwner()) {
            LessonQuery.InstructorRef instructor = support.requireCurrentInstructor();
            if (!note.getInstructorId().equals(instructor.id())) {
                throw new ForbiddenException("FORBIDDEN", "You can write notes only for your own lessons.");
            }
            int editHours = settingService.getInt("note_edit_hours", 48);
            Instant deadline = note.getLessonClosedAt().plus(Duration.ofHours(editHours));
            if (Instant.now().isAfter(deadline)) {
                throw new ForbiddenException("NOTE_EDIT_WINDOW_EXPIRED",
                        "Notes can only be edited by the instructor within " + editHours + " hours. Contact staff.");
            }
        }

        if (!note.getVersion().equals(request.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Lesson note was modified by someone else. Refresh and retry.");
        }

        // Deduplicate submitted skill codes (reject duplicates cleanly).
        Map<String, Integer> requestedRatings = new LinkedHashMap<>();
        for (WriteLessonNoteRequest.SkillRatingItem item : request.skills()) {
            String code = item.skillCode().trim().toUpperCase(java.util.Locale.ROOT);
            if (requestedRatings.containsKey(code)) {
                throw new BadRequestException("DUPLICATE_SKILL", "Duplicate skill code in note: " + code);
            }
            requestedRatings.put(code, item.rating());
        }

        List<Skill> catalogSkills = skillRepository.findByVehicleTypeAndCodeIn(
                note.getVehicleType(), new ArrayList<>(requestedRatings.keySet()));
        Map<String, Skill> skillByCode = catalogSkills.stream()
                .collect(Collectors.toMap(Skill::getCode, s -> s));
        for (String code : requestedRatings.keySet()) {
            if (!skillByCode.containsKey(code)) {
                throw new BadRequestException("UNKNOWN_SKILL",
                        "Unknown skill code for " + note.getVehicleType() + ": " + code);
            }
        }

        note.setPractised(request.practised().trim());
        note.setOverallRating(request.overallRating());
        note.setNextFocus(trimOrNull(request.nextFocus()));
        note.setStaffNote(trimOrNull(request.staffNote()));
        note.setStatus(LessonNoteStatus.WRITTEN);
        note.setWrittenAt(Instant.now());
        note.setWrittenByEmail(user.email());
        LessonNote savedNote = lessonNoteRepository.saveAndFlush(note);

        // Replace skill rows for this note and collect every affected skill code.
        List<LessonSkill> existingRows = lessonSkillRepository.findByLessonNoteIdOrderBySkillNameAsc(savedNote.getId());
        Map<String, LessonSkill> existingByCode = existingRows.stream()
                .collect(Collectors.toMap(LessonSkill::getSkillCode, ls -> ls));
        Set<String> affectedCodes = new HashSet<>(existingByCode.keySet());
        affectedCodes.addAll(requestedRatings.keySet());

        List<LessonSkill> toDelete = existingRows.stream()
                .filter(r -> !requestedRatings.containsKey(r.getSkillCode()))
                .toList();
        if (!toDelete.isEmpty()) {
            lessonSkillRepository.deleteAll(toDelete);
        }

        List<LessonSkill> toSave = new ArrayList<>();
        for (Map.Entry<String, Integer> entry : requestedRatings.entrySet()) {
            String code = entry.getKey();
            Skill skill = skillByCode.get(code);
            LessonSkill row = existingByCode.getOrDefault(code, new LessonSkill());
            row.setLessonNoteId(savedNote.getId());
            row.setLessonId(savedNote.getLessonId());
            row.setLessonOn(savedNote.getLessonOn());
            row.setLearnerId(savedNote.getLearnerId());
            row.setVehicleType(savedNote.getVehicleType());
            row.setSkillCode(code);
            row.setSkillName(skill.getName());
            row.setRating(entry.getValue());
            toSave.add(row);
        }
        List<LessonSkill> savedSkills = lessonSkillRepository.saveAllAndFlush(toSave);

        recalculateLearnerSkills(savedNote.getLearnerId(), savedNote.getVehicleType(), affectedCodes);

        savedSkills.sort(java.util.Comparator.comparing(LessonSkill::getSkillName));
        return toFullResponse(savedNote, savedSkills);
    }

    @Transactional(readOnly = true)
    public PageResponse<LessonNoteResponse> listMyNotesToWrite(Pageable pageable) {
        LessonQuery.InstructorRef instructor = support.requireCurrentInstructor();
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_NOTE_SORTS, DEFAULT_NOTE_SORT);
        Page<LessonNote> notesPage = lessonNoteRepository.findByInstructorIdAndStatus(
                instructor.id(), LessonNoteStatus.PENDING, safe);
        List<LessonNoteResponse> items = notesPage.getContent().stream()
                .map(n -> toFullResponse(n, List.of()))
                .toList();
        return PageResponse.of(items, notesPage.getNumber(), notesPage.getSize(), notesPage.getTotalElements());
    }

    /**
     * Recomputes learner_skill rows strictly from lesson_skill history so edits never double-count.
     */
    private void recalculateLearnerSkills(UUID learnerId, ProgressVehicleType vehicleType, Set<String> skillCodes) {
        if (skillCodes.isEmpty()) {
            return;
        }
        List<LessonSkill> history = lessonSkillRepository.findHistoryForSkills(learnerId, vehicleType, skillCodes);
        Map<String, List<LessonSkill>> historyByCode = history.stream()
                .collect(Collectors.groupingBy(LessonSkill::getSkillCode));

        List<Skill> catalog = skillRepository.findByVehicleTypeAndCodeIn(vehicleType, new ArrayList<>(skillCodes));
        Map<String, Skill> catalogByCode = catalog.stream().collect(Collectors.toMap(Skill::getCode, s -> s));

        Set<UUID> latestNoteIds = historyByCode.values().stream()
                .filter(list -> !list.isEmpty())
                .map(list -> list.get(0).getLessonNoteId())
                .collect(Collectors.toSet());
        Map<UUID, LessonNote> noteById = new HashMap<>();
        if (!latestNoteIds.isEmpty()) {
            for (LessonNote n : lessonNoteRepository.findAllById(latestNoteIds)) {
                noteById.put(n.getId(), n);
            }
        }

        List<LearnerSkill> existing = learnerSkillRepository
                .findByLearnerIdAndVehicleTypeAndSkillCodeIn(learnerId, vehicleType, skillCodes);
        Map<String, LearnerSkill> existingByCode = existing.stream()
                .collect(Collectors.toMap(LearnerSkill::getSkillCode, ls -> ls));

        List<LearnerSkill> toSave = new ArrayList<>();
        List<LearnerSkill> toDelete = new ArrayList<>();

        for (String code : skillCodes) {
            List<LessonSkill> rows = historyByCode.getOrDefault(code, List.of());
            LearnerSkill current = existingByCode.get(code);
            if (rows.isEmpty()) {
                if (current != null) {
                    toDelete.add(current);
                }
                continue;
            }
            LessonSkill latest = rows.get(0);
            Integer previous = rows.size() > 1 ? rows.get(1).getRating() : null;
            Skill cat = catalogByCode.get(code);
            LessonNote latestNote = noteById.get(latest.getLessonNoteId());

            LearnerSkill target = current != null ? current : new LearnerSkill();
            target.setLearnerId(learnerId);
            target.setVehicleType(vehicleType);
            target.setSkillCode(code);
            target.setSkillName(cat != null ? cat.getName() : latest.getSkillName());
            target.setSortOrder(cat != null ? cat.getSortOrder() : 100);
            target.setLatestRating(latest.getRating());
            target.setPreviousRating(previous);
            target.setTimesPractised(rows.size());
            target.setLastPractisedOn(latest.getLessonOn());
            target.setLastInstructorName(latestNote != null ? latestNote.getInstructorName() : null);
            toSave.add(target);
        }

        if (!toDelete.isEmpty()) {
            learnerSkillRepository.deleteAll(toDelete);
        }
        if (!toSave.isEmpty()) {
            learnerSkillRepository.saveAll(toSave);
        }
    }

    public static LessonNoteResponse toFullResponse(LessonNote n, List<LessonSkill> skills) {
        List<LessonNoteResponse.SkillRatingResponse> skillItems = skills.stream()
                .map(s -> new LessonNoteResponse.SkillRatingResponse(s.getSkillCode(), s.getSkillName(), s.getRating()))
                .toList();
        return new LessonNoteResponse(
                n.getId(), n.getLessonId(), n.getLessonNo(), n.getLessonOn(), n.getPackageLessonNo(),
                n.getLearnerId(), n.getLearnerName(), n.getVehicleType(), n.getInstructorId(), n.getInstructorName(),
                n.getStatus(), n.getPractised(), n.getOverallRating(), n.getNextFocus(), n.getStaffNote(),
                skillItems, n.getWrittenAt(), n.getWrittenByEmail(), n.getVersion()
        );
    }

    public static MyLessonNoteResponse toLearnerSafeResponse(LessonNote n, List<LessonSkill> skills) {
        List<LessonNoteResponse.SkillRatingResponse> skillItems = skills.stream()
                .map(s -> new LessonNoteResponse.SkillRatingResponse(s.getSkillCode(), s.getSkillName(), s.getRating()))
                .toList();
        return new MyLessonNoteResponse(
                n.getId(), n.getLessonId(), n.getLessonNo(), n.getLessonOn(), n.getPackageLessonNo(),
                n.getVehicleType(), n.getInstructorName(), n.getStatus(), n.getPractised(),
                n.getOverallRating(), n.getNextFocus(), skillItems, n.getWrittenAt()
        );
    }

    private static String trimOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
