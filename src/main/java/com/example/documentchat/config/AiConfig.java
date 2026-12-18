package com.example.documentchat.config;

import com.example.documentchat.config.LocalMockAi.LocalMockChatModel;
import com.example.documentchat.config.LocalMockAi.LocalMockEmbeddingModel;
import dev.langchain4j.data.segment.TextSegment;
import dev.langchain4j.model.chat.ChatModel;
import dev.langchain4j.model.embedding.EmbeddingModel;
import dev.langchain4j.model.openai.OpenAiChatModel;
import dev.langchain4j.model.openai.OpenAiEmbeddingModel;
import dev.langchain4j.store.embedding.EmbeddingStore;
import dev.langchain4j.store.embedding.inmemory.InMemoryEmbeddingStore;
import dev.langchain4j.store.embedding.qdrant.QdrantEmbeddingStore;
import io.qdrant.client.QdrantClient;
import io.qdrant.client.QdrantGrpcClient;
import io.qdrant.client.grpc.Collections;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

/** Configures lazy LangChain4j chat, embedding, and vector store beans (OpenAI/Qdrant or local mock). */
@Configuration
public class AiConfig {

    private static final Logger log = LoggerFactory.getLogger(AiConfig.class);

    @Bean
    @Lazy
    ChatModel chatModel(
            @Value("${OPENAI_API_KEY:}") String apiKey,
            @Value("${app.ai.chat-model:gpt-4o-mini}") String model,
            @Value("${app.ai.mock:auto}") String mockMode) {
        if (shouldUseMock(mockMode, apiKey)) {
            log.info("Initializing LocalMockChatModel (app.ai.mock={})", mockMode);
            return new LocalMockChatModel();
        }
        requireApiKey(apiKey);
        log.info("Initializing OpenAiChatModel with model={}", model);
        return OpenAiChatModel.builder().apiKey(apiKey).modelName(model).build();
    }

    @Bean
    @Lazy
    EmbeddingModel embeddingModel(
            @Value("${OPENAI_API_KEY:}") String apiKey,
            @Value("${app.ai.embedding-model:text-embedding-3-small}") String model,
            @Value("${app.ai.mock:auto}") String mockMode) {
        if (shouldUseMock(mockMode, apiKey)) {
            log.info("Initializing LocalMockEmbeddingModel (app.ai.mock={})", mockMode);
            return new LocalMockEmbeddingModel();
        }
        requireApiKey(apiKey);
        log.info("Initializing OpenAiEmbeddingModel with model={}", model);
        return OpenAiEmbeddingModel.builder().apiKey(apiKey).modelName(model).build();
    }

    @Bean(destroyMethod = "close")
    @Lazy
    QdrantClient qdrantClient(
            @Value("${app.qdrant.host:localhost}") String host,
            @Value("${app.qdrant.grpc-port:6334}") int port,
            @Value("${app.qdrant.use-tls:false}") boolean useTls,
            @Value("${app.qdrant.api-key:}") String apiKey) {
        log.info("Initializing QdrantClient host={}, grpcPort={}, useTls={}", host, port, useTls);
        var builder = QdrantGrpcClient.newBuilder(host, port, useTls);
        if (!apiKey.isBlank()) {
            builder.withApiKey(apiKey);
        }
        return new QdrantClient(builder.build());
    }

    @Bean
    @Lazy
    EmbeddingStore<TextSegment> embeddingStore(
            ObjectProvider<QdrantClient> qdrantClientProvider,
            @Value("${OPENAI_API_KEY:}") String apiKey,
            @Value("${app.ai.mock:auto}") String mockMode,
            @Value("${app.qdrant.collection:document_chunks}") String collection,
            @Value("${app.qdrant.vector-size:1536}") int vectorSize) throws Exception {
        if (shouldUseMock(mockMode, apiKey)) {
            log.info("Initializing InMemoryEmbeddingStore (app.ai.mock={})", mockMode);
            return new InMemoryEmbeddingStore<>();
        }
        QdrantClient client = qdrantClientProvider.getObject();
        ensureCollectionExists(client, collection, vectorSize);
        return new QdrantEmbeddingStore(client, collection, "text");
    }

    private static void ensureCollectionExists(QdrantClient client, String collection, int vectorSize)
            throws Exception {
        try {
            client.getCollectionInfoAsync(collection).get();
            log.info("Connected to existing Qdrant collection={}", collection);
        } catch (Exception missing) {
            log.info("Creating Qdrant collection={}, vectorSize={}", collection, vectorSize);
            var params = Collections.VectorParams.newBuilder()
                    .setDistance(Collections.Distance.Cosine)
                    .setSize(vectorSize)
                    .build();
            client.createCollectionAsync(collection, params).get();
        }
    }

    private static void requireApiKey(String apiKey) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("OPENAI_API_KEY must be set");
        }
    }

    private static boolean shouldUseMock(String mockMode, String apiKey) {
        String normalized = mockMode == null ? "auto" : mockMode.trim().toLowerCase(Locale.ROOT);
        if ("true".equals(normalized)) {
            return true;
        }
        if ("false".equals(normalized)) {
            return false;
        }
        return apiKey == null || apiKey.isBlank();
    }
}
