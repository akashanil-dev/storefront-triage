package ai.naamaa.triage.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(OutputCaptureExtension.class)
class TriageWorkerTest {
    private DriverManagerDataSource source;
    private JdbcTemplate db;
    private TriageWorker worker;

    @BeforeEach
    void initialize() {
        source = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
        new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(source);
        db = new JdbcTemplate(source);
        var transactions = new TransactionTemplate(new DataSourceTransactionManager(source));
        var classifier = new TriageClassifier(new ObjectMapper(), "", "http://127.0.0.1", "unused", 500);
        worker = new TriageWorker(db, transactions, classifier);
    }

    @Test
    void pollsCommittedReportsAndLeavesWorkflowStatusUnderUserControl() {
        var id = submit("temple", "IN_PROGRESS");

        worker.processNext();

        assertThat(db.queryForMap("select triage_state, category, priority, summary, status from reports where id = ?", id))
                .containsEntry("triage_state", "FALLBACK").containsEntry("category", "UNCATEGORIZED")
                .containsEntry("priority", "MEDIUM").containsEntry("status", "IN_PROGRESS")
                .containsEntry("summary", "Open the report details and review the original description to decide the next step.");
        db.update("update reports set summary = 'Reviewed' where id = ?", id);
        worker.processNext();
        assertThat(summary(id)).isEqualTo("Reviewed");
    }

    @Test
    void anotherWorkerSkipsAnActiveLockAndCanRecoverThatReportAfterRollback() throws SQLException {
        var locked = submit("temple", "RESOLVED");
        var other = submit("artisans", "OPEN");
        db.update("update reports set created_at = timestamp '2020-01-01 00:00:00' where id = ?", locked);
        try (Connection previousWorker = source.getConnection()) {
            previousWorker.setAutoCommit(false);
            try (var lock = previousWorker.prepareStatement("select id from reports where id = ? for update")) {
                lock.setObject(1, locked);
                try (var row = lock.executeQuery()) {
                    assertThat(row.next()).isTrue();
                }
                worker.processNext();
                assertThat(state(locked)).isEqualTo("PENDING");
                assertThat(state(other)).isEqualTo("FALLBACK");
            }
            previousWorker.rollback();
        }
        worker.processNext();
        assertThat(state(locked)).isEqualTo("FALLBACK");
        assertThat(db.queryForObject("select status from reports where id = ?", String.class, locked)).isEqualTo("RESOLVED");
    }

    @Test
    void failedWriteLeavesTheReportEligibleForTheNextPoll(CapturedOutput output) {
        var id = submit("temple", "OPEN");
        db.execute("alter table reports add constraint simulate_failed_write check (triage_state = 'PENDING')");

        worker.processNext();
        assertThat(output.getOut()).contains("Triage transaction failed").doesNotContain("Booking delayed", "Check for a confirmation");
        assertThat(state(id)).isEqualTo("PENDING");
        assertThat(summary(id)).isNull();

        db.execute("alter table reports drop constraint simulate_failed_write");
        worker.processNext();
        assertThat(state(id)).isEqualTo("FALLBACK");
    }

    private UUID submit(String tenant, String status) {
        var id = UUID.randomUUID();
        db.update("insert into reports (id, tenant_id, title, description, status) values (?, ?, ?, ?, ?)",
                id, tenant, "Booking delayed", "Check for a confirmation", status);
        return id;
    }

    private String state(UUID id) {
        return db.queryForObject("select triage_state from reports where id = ?", String.class, id);
    }

    private String summary(UUID id) {
        return db.queryForObject("select summary from reports where id = ?", String.class, id);
    }
}
