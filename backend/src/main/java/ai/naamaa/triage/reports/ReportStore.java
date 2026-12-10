package ai.naamaa.triage.reports;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import ai.naamaa.triage.reports.Report.*;

@Repository
public class ReportStore {
    private static final DataClassRowMapper<Report> MAPPER = new DataClassRowMapper<>(Report.class);
    private final JdbcClient db;

    ReportStore(JdbcClient db) { this.db = db; }

    @Transactional
    public Report submit(String tenant, NewReport request) {
        UUID id = UUID.randomUUID();
        db.sql("""
            INSERT INTO reports(id, tenant_id, title, description, reporter_contact, page_url)
            VALUES(:id, :tenant, :title, :description, :contact, :url)
            """).param("id", id).param("tenant", tenant).param("title", request.title())
                .param("description", request.description()).param("contact", request.reporterContact())
                .param("url", request.pageUrl()).update();
        return find(tenant, id, false);
    }

    List<Report> list(String tenant, Category category, Priority priority, Status status) {
        StringBuilder query = new StringBuilder("SELECT * FROM reports WHERE tenant_id = :tenant");
        if (category != null) query.append(" AND category = :category");
        if (priority != null) query.append(" AND priority = :priority");
        if (status != null) query.append(" AND status = :status");
        query.append(" ORDER BY created_at DESC, id DESC");
        var statement = db.sql(query.toString()).param("tenant", tenant);
        if (category != null) statement = statement.param("category", category.name());
        if (priority != null) statement = statement.param("priority", priority.name());
        if (status != null) statement = statement.param("status", status.name());
        return statement.query(MAPPER).list();
    }

    @Transactional
    public Report changeStatus(String tenant, UUID id, Status next) {
        var current = find(tenant, id, true);
        if (!current.status().permits(next)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Cannot move a report from " + current.status() + " to " + next + ".");
        }
        if (current.status() == next) return current;
        db.sql("UPDATE reports SET status = :next WHERE tenant_id = :tenant AND id = :id")
                .param("next", next.name()).param("tenant", tenant).param("id", id).update();
        return find(tenant, id, false);
    }

    private Report find(String tenant, UUID id, boolean lock) {
        String sql = "SELECT * FROM reports WHERE tenant_id = :tenant AND id = :id";
        return db.sql(lock ? sql + " FOR UPDATE" : sql).param("tenant", tenant).param("id", id)
                .query(MAPPER).optional().orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Report not found in this storefront."));
    }
}
