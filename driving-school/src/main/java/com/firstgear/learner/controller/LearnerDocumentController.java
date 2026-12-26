package com.firstgear.learner.controller;

import com.firstgear.learner.dto.request.AddDocumentRequest;
import com.firstgear.learner.dto.request.RejectDocumentRequest;
import com.firstgear.learner.dto.response.DocumentResponse;
import com.firstgear.learner.service.LearnerDocumentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class LearnerDocumentController {

    private final LearnerDocumentService documentService;

    public LearnerDocumentController(LearnerDocumentService documentService) {
        this.documentService = documentService;
    }

    @PostMapping("/learners/{id}/documents")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'LEARNER')")
    public DocumentResponse addDocument(@PathVariable UUID id,
                                        @Valid @RequestBody AddDocumentRequest request) {
        return documentService.addDocument(id, request);
    }

    @GetMapping("/learners/{id}/documents")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'LEARNER')")
    public List<DocumentResponse> listDocuments(@PathVariable UUID id) {
        return documentService.listDocuments(id);
    }

    @PostMapping("/documents/{id}/verify")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public DocumentResponse verify(@PathVariable UUID id) {
        return documentService.verifyDocument(id);
    }

    @PostMapping("/documents/{id}/reject")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public DocumentResponse reject(@PathVariable UUID id,
                                   @Valid @RequestBody RejectDocumentRequest request) {
        return documentService.rejectDocument(id, request);
    }
}
