package ai.naamaa.triage.worker;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;

@Component
@ConditionalOnProperty(name = "triage.worker.enabled", havingValue = "true", matchIfMissing = true)
class TriageWorker {
    private static final Logger log = LoggerFactory.getLogger(TriageWorker.class);
    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final TriageClassifier classifier;

    TriageWorker(JdbcTemplate db, TransactionTemplate transactions, TriageClassifier classifier) {
        this.db = db;
        this.transactions = transactions;
        this.classifier = classifier;
    }

    @Scheduled(fixedDelayString = "${triage.worker.poll-ms:500}")
    void processNext() {
        try {
            transactions.executeWithoutResult(transaction -> processOneInTransaction());
        } catch (DataAccessException | TransactionException ex) {
            // Database error messages can contain row contents. A later poll retries pending work.
            log.error("Triage transaction failed ({})", ex.getClass().getSimpleName());
        }
    }

    private void processOneInTransaction() {
        // Holding one lock through the bounded provider call lets PostgreSQL recover work on disconnect.
        var reports = db.query("""
                SELECT id, tenant_id, title, description FROM reports
                WHERE triage_state = 'PENDING'
                ORDER BY created_at, id
                LIMIT 1 FOR UPDATE SKIP LOCKED
                """, (row, index) -> new PendingReport(row.getObject("id", UUID.class), row.getString("tenant_id"),
                row.getString("title"), row.getString("description")));
        if (reports.isEmpty()) {
            return;
        }

        var report = reports.getFirst();
        var result = classifier.classify(report.title(), report.description());
        db.update("""
                UPDATE reports SET triage_state = ?, category = ?, priority = ?, summary = ?
                WHERE id = ? AND tenant_id = ? AND triage_state = 'PENDING'
                """, result.state(), result.category(), result.priority(), result.summary(), report.id(), report.tenant());
    }

    private record PendingReport(UUID id, String tenant, String title, String description) {}
}
