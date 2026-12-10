package ai.naamaa.triage.reports;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.net.URI;

public record NewReport(
        @NotBlank @Size(max = 160) String title,
        @NotBlank @Size(max = 4000) String description,
        @Size(max = 240) String reporterContact,
        @Size(max = 2048) String pageUrl) {
    public NewReport {
        title = clean(title);
        description = clean(description);
        reporterContact = clean(reporterContact);
        pageUrl = clean(pageUrl);
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    boolean hasValidPageUrl() {
        if (pageUrl == null) return true;
        try {
            URI url = URI.create(pageUrl);
            return url.getHost() != null && ("https".equalsIgnoreCase(url.getScheme())
                    || "http".equalsIgnoreCase(url.getScheme()));
        } catch (IllegalArgumentException malformed) {
            return false;
        }
    }
}
