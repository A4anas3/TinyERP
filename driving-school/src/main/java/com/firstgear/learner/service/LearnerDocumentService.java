package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.AddDocumentRequest;
import com.firstgear.learner.dto.request.RejectDocumentRequest;
import com.firstgear.learner.dto.response.DocumentResponse;
import com.firstgear.learner.entity.DocumentStatus;
import com.firstgear.learner.entity.DocumentType;
import com.firstgear.learner.entity.Learner;
import com.firstgear.learner.entity.LearnerDocument;
import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.mapper.LearnerDocumentMapper;
import com.firstgear.learner.repository.LearnerDocumentRepository;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.FileStorageService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class LearnerDocumentService {

    public static final String LEARNER_DOCS_CATEGORY = "learner-docs";

    public static final List<DocumentType> REQUIRED_BASE_DOCS = List.of(
            DocumentType.ID_PROOF,
            DocumentType.ADDRESS_PROOF,
            DocumentType.AGE_PROOF,
            DocumentType.PHOTO
    );

    private final LearnerDocumentRepository documentRepository;
    private final LearnerRepository learnerRepository;
    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final LearnerDocumentMapper documentMapper;
    private final LearnerService learnerService;
    private final FileStorageService fileStorageService;
    private final CurrentUserProvider currentUserProvider;

    public LearnerDocumentService(LearnerDocumentRepository documentRepository,
                                  LearnerRepository learnerRepository,
                                  LicenceCaseRepository licenceCaseRepository,
                                  LicenceStageLogRepository stageLogRepository,
                                  LearnerDocumentMapper documentMapper,
                                  LearnerService learnerService,
                                  FileStorageService fileStorageService,
                                  CurrentUserProvider currentUserProvider) {
        this.documentRepository = documentRepository;
        this.learnerRepository = learnerRepository;
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.documentMapper = documentMapper;
        this.learnerService = learnerService;
        this.fileStorageService = fileStorageService;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public DocumentResponse addDocument(UUID learnerId, AddDocumentRequest req) {
        Learner learner = learnerService.requireStaffOrOwningLearner(learnerId);
        fileStorageService.validateFileMetadata(req.mimeType(), 1);
        if (req.idLastFour() != null && req.idLastFour().length() > 4) {
            throw new BadRequestException("ID_NUMBER_FORBIDDEN", "Only the last 4 characters of an ID number may be stored.");
        }

        String rawPath = req.filePath().trim().replace('\\', '/');
        while (rawPath.startsWith("/")) {
            rawPath = rawPath.substring(1);
        }
        if (rawPath.contains("..") || !rawPath.startsWith(LEARNER_DOCS_CATEGORY + "/")) {
            throw new ForbiddenException("INVALID_FILE_PATH",
                    "Document file must be uploaded under the learner-docs category.");
        }
        if (documentRepository.existsByFilePath(rawPath)) {
            throw new ConflictException("FILE_ALREADY_ATTACHED",
                    "This uploaded file is already attached to a learner document.");
        }
        // Delegates ownership, category, existence, and single-use checks to shared FileStorageService (L11).
        fileStorageService.claimUpload(rawPath, LEARNER_DOCS_CATEGORY, learner.getId().toString());

        LearnerDocument doc = LearnerDocument.builder()
                .learnerId(learner.getId())
                .learnerName(learner.getFullName())
                .docType(req.docType())
                .idLastFour(req.idLastFour() == null || req.idLastFour().isBlank() ? null : req.idLastFour().trim())
                .filePath(rawPath)
                .fileName(req.fileName().trim())
                .mimeType(req.mimeType().trim().toLowerCase())
                .status(DocumentStatus.UPLOADED)
                .build();
        LearnerDocument saved = documentRepository.save(doc);
        SignedUrlResponse download = fileStorageService.createDownloadUrl(saved.getFilePath());
        return documentMapper.toResponse(saved, download);
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listDocuments(UUID learnerId) {
        learnerService.requireStaffOrOwningLearner(learnerId);
        return documentRepository.findByLearnerIdOrderByCreatedAtDesc(learnerId).stream()
                .map(doc -> documentMapper.toResponse(doc, fileStorageService.createDownloadUrl(doc.getFilePath())))
                .toList();
    }

    @Transactional
    public DocumentResponse verifyDocument(UUID documentId) {
        LearnerDocument doc = findById(documentId);
        String actorEmail = currentUserProvider.require().email();
        doc.setStatus(DocumentStatus.VERIFIED);
        doc.setRejectReason(null);
        doc.setVerifiedByEmail(actorEmail);
        doc.setVerifiedAt(Instant.now());
        LearnerDocument saved = documentRepository.save(doc);

        recalculateDocumentCompleteness(saved.getLearnerId(), actorEmail);
        if (saved.getDocType() == DocumentType.PHOTO) {
            updateLearnerPhoto(saved);
        }

        return documentMapper.toResponse(saved, fileStorageService.createDownloadUrl(saved.getFilePath()));
    }

    @Transactional
    public DocumentResponse rejectDocument(UUID documentId, RejectDocumentRequest req) {
        LearnerDocument doc = findById(documentId);
        String actorEmail = currentUserProvider.require().email();
        doc.setStatus(DocumentStatus.REJECTED);
        doc.setRejectReason(req.rejectReason().trim());
        doc.setVerifiedByEmail(actorEmail);
        doc.setVerifiedAt(Instant.now());
        LearnerDocument saved = documentRepository.save(doc);

        recalculateDocumentCompleteness(saved.getLearnerId(), actorEmail);
        if (saved.getDocType() == DocumentType.PHOTO) {
            updateLearnerPhoto(saved);
        }

        return documentMapper.toResponse(saved, fileStorageService.createDownloadUrl(saved.getFilePath()));
    }

    @Transactional
    public void recalculateDocumentCompleteness(UUID learnerId, String actorEmail) {
        Learner learner = learnerRepository.findById(learnerId)
                .orElseThrow(() -> new ResourceNotFoundException("LEARNER_NOT_FOUND", "Learner not found."));
        List<String> missing = missingRequiredDocuments(learnerId);
        boolean complete = missing.isEmpty();
        learner.setDocumentsComplete(complete);

        List<LicenceCase> cases = licenceCaseRepository.findByLearnerId(learnerId);
        for (LicenceCase lc : cases) {
            lc.setMissingDocuments(missing.isEmpty() ? null : missing.toArray(String[]::new));
            if (complete && lc.getStage() == LicenceStage.DOCS_PENDING) {
                String from = lc.getStage().name();
                lc.setStage(LicenceStage.DOCS_COLLECTED);
                stageLogRepository.save(LicenceStageLog.builder()
                        .licenceCaseId(lc.getId())
                        .learnerId(learnerId)
                        .fromStage(from)
                        .toStage(LicenceStage.DOCS_COLLECTED.name())
                        .note("All required documents verified")
                        .changedByEmail(actorEmail)
                        .build());
                learner.setLicenceStage(LicenceStage.DOCS_COLLECTED.name());
            }
        }
        licenceCaseRepository.saveAll(cases);
        learnerRepository.save(learner);
    }

    /**
     * Required document types that have no verified document yet, in checklist order.
     */
    @Transactional(readOnly = true)
    public List<String> missingRequiredDocuments(UUID learnerId) {
        List<String> missing = new ArrayList<>();
        for (DocumentType reqType : REQUIRED_BASE_DOCS) {
            if (!documentRepository.existsByLearnerIdAndDocTypeAndStatus(learnerId, reqType, DocumentStatus.VERIFIED)) {
                missing.add(reqType.name());
            }
        }
        return missing;
    }

    /**
     * learner.photo_path follows the verified photo; a photo rejected later is removed again.
     */
    private void updateLearnerPhoto(LearnerDocument photo) {
        learnerRepository.findById(photo.getLearnerId()).ifPresent(learner -> {
            if (photo.getStatus() == DocumentStatus.VERIFIED) {
                learner.setPhotoPath(photo.getFilePath());
            } else if (photo.getFilePath().equals(learner.getPhotoPath())) {
                learner.setPhotoPath(null);
            }
            learnerRepository.save(learner);
        });
    }

    private LearnerDocument findById(UUID id) {
        return documentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Document not found."));
    }
}
