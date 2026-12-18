package com.example.documentchat.document;

import com.example.documentchat.document.DocumentDtos.ChatRequest;
import com.example.documentchat.document.DocumentDtos.ChatResponse;
import com.example.documentchat.document.DocumentDtos.UploadResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Protected endpoints for indexing uploaded documents and answering questions about them. */
@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private final DocumentService documentService;

    public DocumentController(DocumentService documentService) {
        this.documentService = documentService;
    }

    @PostMapping(value = "/upload", consumes = "multipart/form-data")
    public UploadResponse upload(@RequestPart("file") MultipartFile file, Authentication auth) {
        return documentService.upload(file, auth.getName());
    }

    @PostMapping("/chat")
    public ChatResponse chat(@Valid @RequestBody ChatRequest request, Authentication auth) {
        return documentService.chat(request, auth.getName());
    }
}
