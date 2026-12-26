package com.firstgear.shared.service;

import com.firstgear.shared.dto.response.SignedUrlResponse;

import java.io.InputStream;

public interface FileStorageService {

    SignedUrlResponse createUploadUrl(String category, String fileName, String mimeType, long sizeBytes);

    SignedUrlResponse createDownloadUrl(String filePath);

    String saveInternalBytes(String category, String fileName, String mimeType, byte[] content);

    void storeByToken(String token, String contentType, byte[] content);

    void storeByToken(String token, String contentType, Long contentLength, InputStream inputStream);

    StoredFileContent loadByToken(String token);

    void claimUpload(String filePath, String category, String usedBy);

    void validateFileMetadata(String mimeType, long sizeBytes);

    record StoredFileContent(String filePath, String mimeType, String fileName, byte[] bytes) {
    }
}
