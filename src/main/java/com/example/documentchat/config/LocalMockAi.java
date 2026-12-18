package com.example.documentchat.config;

import dev.langchain4j.data.embedding.Embedding;
import dev.langchain4j.data.message.AiMessage;
import dev.langchain4j.data.message.ChatMessage;
import dev.langchain4j.data.message.UserMessage;
import dev.langchain4j.data.segment.TextSegment;
import dev.langchain4j.model.chat.ChatModel;
import dev.langchain4j.model.chat.request.ChatRequest;
import dev.langchain4j.model.chat.response.ChatResponse;
import dev.langchain4j.model.embedding.EmbeddingModel;
import dev.langchain4j.model.output.Response;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

final class LocalMockAi {
    private LocalMockAi() {}

    static final class LocalMockEmbeddingModel implements EmbeddingModel {
        private static final int DIMENSIONS = 256;

        @Override
        public Response<List<Embedding>> embedAll(List<TextSegment> textSegments) {
            List<Embedding> embeddings = textSegments.stream()
                    .map(segment -> vectorize(segment.text()))
                    .toList();
            return Response.from(embeddings);
        }

        @Override
        public int dimension() {
            return DIMENSIONS;
        }

        private static Embedding vectorize(String text) {
            float[] vector = new float[DIMENSIONS];
            vector[0] = 0.35f;
            for (String token : tokenize(text)) {
                int bucket = Math.floorMod(token.hashCode(), DIMENSIONS - 1) + 1;
                vector[bucket] += 1.0f;
            }
            Embedding embedding = Embedding.from(vector);
            embedding.normalize();
            return embedding;
        }
    }

    static final class LocalMockChatModel implements ChatModel {
        private static final String EXCERPTS_MARKER = "DOCUMENT EXCERPTS:\n";
        private static final String QUESTION_MARKER = "\n\nQUESTION:\n";

        @Override
        public ChatResponse doChat(ChatRequest request) {
            String prompt = extractLastUserText(request.messages());
            String answer = buildMockAnswer(prompt);
            return ChatResponse.builder()
                    .aiMessage(AiMessage.from(answer))
                    .build();
        }

        private static String extractLastUserText(List<ChatMessage> messages) {
            for (int i = messages.size() - 1; i >= 0; i--) {
                if (messages.get(i) instanceof UserMessage userMessage) {
                    return userMessage.singleText();
                }
            }
            return "";
        }

        private static String buildMockAnswer(String prompt) {
            int excerptsStart = prompt.indexOf(EXCERPTS_MARKER);
            int questionStart = prompt.indexOf(QUESTION_MARKER);
            if (excerptsStart < 0 || questionStart <= excerptsStart) {
                return "[Local Mock Mode] Received prompt: " + truncate(prompt, 240);
            }

            String context = prompt.substring(excerptsStart + EXCERPTS_MARKER.length(), questionStart).trim();
            String question = prompt.substring(questionStart + QUESTION_MARKER.length()).trim();
            Set<String> queryTokens = tokenize(question).stream()
                    .filter(token -> token.length() > 2)
                    .collect(Collectors.toSet());

            List<String> candidateLines = Arrays.stream(context.split("\\R+|(?<=[.!?])\\s+"))
                    .map(String::trim)
                    .filter(line -> !line.isEmpty() && !line.equals("---"))
                    .toList();

            List<String> ranked = candidateLines.stream()
                    .sorted(Comparator.comparingInt((String line) -> overlapScore(line, queryTokens)).reversed())
                    .limit(3)
                    .toList();

            String summary = ranked.isEmpty() ? truncate(context, 400) : String.join(" ", ranked);
            return "[Local Mock Mode] Based on the retrieved document excerpts for \""
                    + question + "\":\n\n" + truncate(summary, 700);
        }

        private static int overlapScore(String line, Set<String> queryTokens) {
            if (queryTokens.isEmpty()) return 0;
            int score = 0;
            for (String token : tokenize(line)) {
                if (queryTokens.contains(token)) score++;
            }
            return score;
        }

        private static String truncate(String text, int maxLength) {
            if (text.length() <= maxLength) return text;
            return text.substring(0, maxLength - 3) + "...";
        }
    }

    private static List<String> tokenize(String text) {
        if (text == null || text.isBlank()) return List.of();
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
                .filter(token -> !token.isBlank())
                .toList();
    }
}
