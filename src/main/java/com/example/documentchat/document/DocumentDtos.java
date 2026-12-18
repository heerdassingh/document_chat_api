package com.example.documentchat.document;

import jakarta.validation.constraints.NotBlank;

public final class DocumentDtos {
    private DocumentDtos() {}

    public record UploadResponse(String documentId, String filename, int chunks) {}
    public record ChatRequest(@NotBlank String documentId, @NotBlank String question) {}
    public record ChatResponse(String documentId, String answer) {}
}
