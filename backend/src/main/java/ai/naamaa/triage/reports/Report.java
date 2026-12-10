package ai.naamaa.triage.reports;

import java.time.OffsetDateTime;
import java.util.UUID;

public record Report(UUID id, String tenantId, String title, String description,
                     String reporterContact, String pageUrl, Status status,
                     String triageState, Category category, Priority priority,
                     String summary, OffsetDateTime createdAt) {
    public enum Status {
        OPEN, IN_PROGRESS, RESOLVED;

        boolean permits(Status next) {
            return this == next || (this == OPEN && next == IN_PROGRESS)
                    || (this == IN_PROGRESS && next == RESOLVED);
        }
    }
    public enum Category { BUG, UI_FRICTION, FEATURE_REQUEST, BOOKING_PAYMENT, OTHER, UNCATEGORIZED }
    public enum Priority { LOW, MEDIUM, HIGH }
}
