package com.example.documentchat.document;

import com.example.documentchat.document.DocumentDtos.ChatRequest;
import com.example.documentchat.document.DocumentDtos.ChatResponse;
import com.example.documentchat.document.DocumentDtos.UploadResponse;
import dev.langchain4j.data.document.Document;
import dev.langchain4j.data.document.Metadata;
import dev.langchain4j.data.document.parser.apache.tika.ApacheTikaDocumentParser;
import dev.langchain4j.data.document.splitter.DocumentSplitters;
import dev.langchain4j.data.embedding.Embedding;
import dev.langchain4j.data.segment.TextSegment;
import dev.langchain4j.model.chat.ChatModel;
import dev.langchain4j.model.embedding.EmbeddingModel;
import dev.langchain4j.store.embedding.EmbeddingMatch;
import dev.langchain4j.store.embedding.EmbeddingSearchRequest;
import dev.langchain4j.store.embedding.EmbeddingStore;
import dev.langchain4j.store.embedding.filter.MetadataFilterBuilder;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.BeansException;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/** Handles document parsing, chunk embedding, vector storage, and grounded RAG chat. */
@Service
public class DocumentService {

    private static final Logger log = LoggerFactory.getLogger(DocumentService.class);
    private static final long MAX_FILE_BYTES = 20L * 1024 * 1024;
    private static final int CHUNK_SIZE = 1000;
    private static final int CHUNK_OVERLAP = 150;
    private static final int MAX_SEARCH_RESULTS = 5;
    private static final double MIN_SIMILARITY_SCORE = 0.20;

    private final EmbeddingModel embeddingModel;
    private final EmbeddingStore<TextSegment> embeddingStore;
    private final ChatModel chatModel;

    public DocumentService(
            @Lazy EmbeddingModel embeddingModel,
            @Lazy EmbeddingStore<TextSegment> embeddingStore,
            @Lazy ChatModel chatModel) {
        this.embeddingModel = embeddingModel;
        this.embeddingStore = embeddingStore;
        this.chatModel = chatModel;
    }

    /** Validates, parses, chunks, embeds, and indexes a user-uploaded document. */
    public UploadResponse upload(MultipartFile file, String username) {
        String rawFilename = file == null ? null : file.getOriginalFilename();
        log.info("Document upload started: username={}, filename={}, sizeBytes={}",
                username, rawFilename, file == null ? 0 : file.getSize());

        validateFile(file);
        String filename = rawFilename == null ? "document" : rawFilename;
        List<TextSegment> chunks = parseAndSplit(file, username, filename);
        return indexChunks(chunks, username, filename);
    }

    /** Retrieves matching chunks owned by the user and generates a grounded answer. */
    public ChatResponse chat(ChatRequest request, String username) {
        log.info("Document chat request: username={}, documentId={}", username, request.documentId());
        var ownershipFilter = MetadataFilterBuilder.metadataKey("owner").isEqualTo(username)
                .and(MetadataFilterBuilder.metadataKey("documentId").isEqualTo(request.documentId()));

        try {
            var searchRequest = EmbeddingSearchRequest.builder()
                    .queryEmbedding(embeddingModel.embed(request.question()).content())
                    .maxResults(MAX_SEARCH_RESULTS)
                    .minScore(MIN_SIMILARITY_SCORE)
                    .filter(ownershipFilter)
                    .build();

            List<EmbeddingMatch<TextSegment>> matches = embeddingStore.search(searchRequest).matches();
            if (matches.isEmpty()) {
                log.warn("Document chat found no matching chunks: username={}, documentId={}",
                        username, request.documentId());
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "No matching chunks found for this document; check its ID and your access");
            }

            String answer = chatModel.chat(buildPrompt(matches, request.question()));
            log.info("Document chat completed: username={}, documentId={}, matchedChunks={}",
                    username, request.documentId(), matches.size());
            return new ChatResponse(request.documentId(), answer);
        } catch (BeansException exception) {
            log.error("Document chat failed: chat service unavailable for username={}, documentId={}",
                    username, request.documentId(), exception);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Document chat service is not configured or unavailable", exception);
        }
    }

    private List<TextSegment> parseAndSplit(MultipartFile file, String username, String filename) {
        List<TextSegment> chunks;
        try (InputStream input = file.getInputStream()) {
            Document document = new ApacheTikaDocumentParser().parse(input);
            chunks = DocumentSplitters.recursive(CHUNK_SIZE, CHUNK_OVERLAP).split(document);
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (Exception exception) {
            log.warn("Document parse failed: username={}, filename={}", username, filename, exception);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Could not read document. Check its format and try again.", exception);
        }

        if (chunks.isEmpty()) {
            log.warn("Document upload rejected: no readable text for username={}, filename={}", username, filename);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No readable text found in the document");
        }
        return chunks;
    }

    private UploadResponse indexChunks(List<TextSegment> chunks, String username, String filename) {
        try {
            String documentId = UUID.randomUUID().toString();
            List<Embedding> vectors = embeddingModel.embedAll(chunks).content();
            List<TextSegment> taggedChunks = chunks.stream()
                    .map(chunk -> withOwnershipMetadata(chunk, username, documentId, filename))
                    .toList();
            embeddingStore.addAll(vectors, taggedChunks);
            log.info("Document upload completed: username={}, documentId={}, filename={}, chunks={}",
                    username, documentId, filename, taggedChunks.size());
            return new UploadResponse(documentId, filename, taggedChunks.size());
        } catch (BeansException exception) {
            log.error("Document upload failed: indexing service unavailable for username={}, filename={}",
                    username, filename, exception);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Document indexing service is not configured or unavailable", exception);
        }
    }

    private static String buildPrompt(List<EmbeddingMatch<TextSegment>> matches, String question) {
        String context = matches.stream()
                .map(match -> match.embedded().text())
                .collect(Collectors.joining("\n\n---\n\n"));
        return "Answer the question using only the document excerpts below. "
                + "If the answer is not present, say you could not find it in this document."
                + "\n\nDOCUMENT EXCERPTS:\n" + context
                + "\n\nQUESTION:\n" + question;
    }

    private static TextSegment withOwnershipMetadata(
            TextSegment chunk,
            String username,
            String documentId,
            String filename) {
        Metadata metadata = new Metadata();
        metadata.put("owner", username);
        metadata.put("documentId", documentId);
        metadata.put("filename", filename);
        return TextSegment.from(chunk.text(), metadata);
    }

    private static void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            log.warn("Document upload rejected: empty file");
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File is empty");
        }
        if (file.getSize() > MAX_FILE_BYTES) {
            log.warn("Document upload rejected: file size {} exceeds max {} bytes", file.getSize(), MAX_FILE_BYTES);
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Maximum file size is 20 MB");
        }

        String filename = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String contentType = file.getContentType() == null ? "" : file.getContentType();
        boolean supported = contentType.startsWith("text/")
                || contentType.equals("application/pdf")
                || contentType.contains("wordprocessingml")
                || filename.matches("(?i).*\\.(txt|md|pdf|docx)$");
        if (!supported) {
            log.warn("Document upload rejected: unsupported media type contentType={}, filename={}", contentType, filename);
            throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                    "Supported files: TXT, MD, PDF, DOCX");
        }
    }
}
