package com.firstgear.shared.controller;

import com.firstgear.shared.dto.request.SignedUploadRequest;
import com.firstgear.shared.dto.response.SignedUrlResponse;
import com.firstgear.shared.service.FileStorageService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

@RestController
@RequestMapping("/api/v1/files")
public class FileController {

    private final FileStorageService fileStorageService;

    public FileController(FileStorageService fileStorageService) {
        this.fileStorageService = fileStorageService;
    }

    @PostMapping("/upload-url")
    public SignedUrlResponse createUploadUrl(@Valid @RequestBody SignedUploadRequest request) {
        return fileStorageService.createUploadUrl(
                request.category(),
                request.fileName(),
                request.mimeType(),
                request.sizeBytes()
        );
    }

    @GetMapping("/download-url")
    @PreAuthorize("hasAnyRole('OWNER', 'STAFF')")
    public SignedUrlResponse createDownloadUrl(@RequestParam String filePath) {
        return fileStorageService.createDownloadUrl(filePath);
    }

    @PutMapping("/content/{token}")
    public ResponseEntity<Void> uploadSigned(@PathVariable String token,
                                             HttpServletRequest request) throws IOException {
        long rawLength = request.getContentLengthLong();
        Long contentLength = rawLength >= 0 ? rawLength : null;
        fileStorageService.storeByToken(token, request.getContentType(), contentLength, request.getInputStream());
        return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
    }

    @GetMapping("/content/{token}")
    public ResponseEntity<byte[]> downloadSigned(@PathVariable String token) {
        FileStorageService.StoredFileContent file = fileStorageService.loadByToken(token);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(file.mimeType()));
        headers.setContentDisposition(ContentDisposition.inline().filename(file.fileName()).build());
        return ResponseEntity.ok().headers(headers).body(file.bytes());
    }
}
