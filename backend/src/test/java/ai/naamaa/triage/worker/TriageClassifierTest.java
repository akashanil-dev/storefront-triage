package ai.naamaa.triage.worker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static java.time.Duration.ofSeconds;

@ExtendWith(OutputCaptureExtension.class)
class TriageClassifierTest {
    private final ObjectMapper json = new ObjectMapper();
    private final AtomicReference<JsonNode> payload = new AtomicReference<>();
    private final AtomicReference<String> authorization = new AtomicReference<>();
    private final AtomicInteger requests = new AtomicInteger();
    private final ExecutorService handlers = Executors.newVirtualThreadPerTaskExecutor();
    private HttpServer server;
    private String baseUrl;

    @BeforeEach
    void openServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        baseUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1/";
        server.setExecutor(handlers);
        server.start();
    }

    @AfterEach
    void closeServer() {
        server.stop(0);
        handlers.shutdownNow();
    }

    @Test
    void classifiesUsingOnlyTheSubmittedTitleAndDescriptionAsReportData() throws Exception {
        String summary = "Check why the UPI payment completes without confirming the booking.";
        respond(200, envelope(json.writeValueAsString(Map.of(
                "category", "BOOKING_PAYMENT", "priority", "HIGH", "summary", summary))));

        var result = classify();

        assertThat(result.state()).isEqualTo("CLASSIFIED");
        assertThat(result.category()).isEqualTo("BOOKING_PAYMENT");
        assertThat(result.priority()).isEqualTo("HIGH");
        assertThat(result.summary()).isEqualTo(summary);
        assertThat(authorization.get()).isEqualTo("Bearer test-secret");
        assertThat(payload.get().path("model").asText()).isEqualTo("mock-model");
        JsonNode messages = payload.get().path("messages");
        assertThat(messages.size()).isEqualTo(2);
        assertThat(messages.get(1).path("role").asText()).isEqualTo("user");
        assertThat(json.readTree(messages.get(1).path("content").asText())).isEqualTo(
                json.readTree("{\"title\":\"UPI charged\",\"description\":\"Booking still pending\"}"));
    }

    @Test
    void skipsProviderWhenTheKeyIsBlank(CapturedOutput output) {
        respond(200, "unexpected provider request");
        var result = classifier(" ", 1500).classify("UPI charged", "Booking still pending");

        assertFallback(result);
        assertThat(requests.get()).isZero();
        assertThat(output.getOut()).contains("missing API key");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "", "unparseable",
            "{\"category\":\"URGENT\",\"priority\":\"HIGH\",\"summary\":\"Review the booking.\"}",
            "{\"category\":\"BUG\",\"priority\":\"URGENT\",\"summary\":\"Review the booking.\"}",
            "{\"category\":\"BUG\",\"priority\":\"HIGH\",\"summary\":\"  \"}",
            "{\"category\":\"BUG\",\"priority\":\"HIGH\",\"summary\":false}",
            "{\"category\":\"BUG\",\"priority\":\"HIGH\",\"summary\":\"Review.\"} ignored",
            "{\"category\":\"OTHER\",\"category\":\"BUG\",\"priority\":\"LOW\",\"summary\":\"Review.\"}",
            "{\"category\":\"BUG\",\"priority\":\"HIGH\",\"summary\":\"Check. Inspect. Review.\"}"
    })
    void rejectsInvalidProviderContent(String content) throws IOException {
        respond(200, envelope(content));
        assertFallback(classify());
    }

    @Test
    void rejectsProviderPayloadsThatExceedTheResponseBudget() throws IOException {
        String classification = json.writeValueAsString(Map.of("category", "OTHER", "priority", "LOW",
                "summary", "Review the report."));
        // A padded but valid response distinguishes the size guard from ordinary JSON validation.
        respond(200, " ".repeat(64 * 1024) + envelope(classification));
        assertFallback(classify());
    }

    @Test
    void rejectsOverlongSummary() throws IOException {
        respond(200, envelope(json.writeValueAsString(Map.of(
                "category", "OTHER", "priority", "LOW", "summary", "a".repeat(321)))));
        assertFallback(classify());
    }

    @Test
    void rejectsSummaryWithAControlCharacterThatCannotBeStoredInPostgres() throws IOException {
        respond(200, envelope(json.writeValueAsString(Map.of(
                "category", "OTHER", "priority", "LOW", "summary", "Review" + (char) 0 + " booking."))));
        assertFallback(classify());
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "{", "null"})
    void handlesMalformedProviderEnvelope(String body) {
        respond(200, body);
        assertFallback(classify());
    }

    @Test
    void providerErrorsDoNotLeakReportContentSecretsOrResponseIntoLogs(CapturedOutput output) {
        respond(429, "private-provider-details");
        assertFallback(classify());

        assertThat(output.getOut()).contains("429")
                .doesNotContain("UPI charged", "Booking still pending", "private-provider-details", "test-secret");
    }

    @Test
    void boundsWaitWhenProviderSendsHeadersButNeverFinishesTheBody() {
        var headersSent = new CountDownLatch(1);
        server.createContext("/v1/chat/completions", exchange -> {
            try (exchange) {
                exchange.sendResponseHeaders(200, 0);
                exchange.getResponseBody().write('{');
                exchange.getResponseBody().flush();
                headersSent.countDown();
                try {
                    Thread.sleep(2500);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }
        });
        var classifier = classifier("test-secret", 600);
        assertTimeoutPreemptively(ofSeconds(2), () ->
                assertFallback(classifier.classify("UPI charged", "Booking still pending")));
        assertThat(headersSent.getCount()).isZero();
    }

    private void assertFallback(TriageResult result) {
        assertThat(result.state()).isEqualTo("FALLBACK");
        assertThat(result.category()).isEqualTo("UNCATEGORIZED");
        assertThat(result.priority()).isEqualTo("MEDIUM");
        assertThat(result.summary()).isEqualTo("Open the report details and review the original description to decide the next step.");
    }

    private TriageResult classify() {
        return classifier("test-secret", 1500).classify("UPI charged", "Booking still pending");
    }

    private TriageClassifier classifier(String key, int timeoutMs) {
        return new TriageClassifier(json, key, baseUrl, "mock-model", timeoutMs);
    }

    private String envelope(String content) throws IOException {
        return json.writeValueAsString(Map.of("choices", List.of(Map.of("message",
                Map.of("role", "assistant", "content", content)))));
    }

    private void respond(int status, String body) {
        server.createContext("/v1/chat/completions", exchange -> send(exchange, status, body));
    }

    private void send(HttpExchange exchange, int status, String body) throws IOException {
        try (exchange) {
            requests.incrementAndGet();
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            payload.set(json.readTree(exchange.getRequestBody()));
            byte[] bytes = body.getBytes(UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
        }
    }
}
