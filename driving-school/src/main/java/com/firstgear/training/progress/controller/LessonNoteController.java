package com.firstgear.training.progress.controller;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.progress.dto.request.WriteLessonNoteRequest;
import com.firstgear.training.progress.dto.response.LessonNoteResponse;
import com.firstgear.training.progress.service.LessonNoteService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class LessonNoteController {

    private final LessonNoteService lessonNoteService;

    public LessonNoteController(LessonNoteService lessonNoteService) {
        this.lessonNoteService = lessonNoteService;
    }

    @GetMapping("/lessons/{id}/note")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public LessonNoteResponse getNote(@PathVariable UUID id) {
        return lessonNoteService.getNote(id);
    }

    @PutMapping("/lessons/{id}/note")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'INSTRUCTOR')")
    public LessonNoteResponse writeNote(@PathVariable UUID id, @Valid @RequestBody WriteLessonNoteRequest request) {
        return lessonNoteService.writeNote(id, request);
    }

    @GetMapping("/me/notes-to-write")
    @PreAuthorize("hasRole('INSTRUCTOR')")
    public PageResponse<LessonNoteResponse> notesToWrite(@PageableDefault(size = 20) Pageable pageable) {
        return lessonNoteService.listMyNotesToWrite(pageable);
    }
}
