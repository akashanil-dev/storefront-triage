package ai.naamaa.triage.reports;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import ai.naamaa.triage.reports.Report.*;

@RestController
@RequestMapping("/api/reports")
public class ReportController {
    private static final String TENANT = "X-Tenant-Id";
    private static final Pattern TENANT_ID = Pattern.compile("[a-z0-9][a-z0-9-]{0,79}");
    private final ReportStore store;

    ReportController(ReportStore store) { this.store = store; }

    private String tenantId(String header) {
        if (!TENANT_ID.matcher(header).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide a valid storefront ID in X-Tenant-Id.");
        }
        return header;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Report submit(@RequestHeader(TENANT) String tenant, @Valid @RequestBody NewReport body) {
        if (!body.hasValidPageUrl()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page URL must be an absolute HTTP or HTTPS URL.");
        }
        return store.submit(tenantId(tenant), body);
    }

    @GetMapping
    public List<Report> list(@RequestHeader(TENANT) String tenant,
                             @RequestParam(required = false) Category category,
                             @RequestParam(required = false) Priority priority,
                             @RequestParam(required = false) Status status) {
        return store.list(tenantId(tenant), category, priority, status);
    }

    record StatusChange(@NotNull Status status) {}

    @PatchMapping("/{id}/status")
    public Report changeStatus(@RequestHeader(TENANT) String tenant, @PathVariable UUID id,
                               @Valid @RequestBody StatusChange change) {
        return store.changeStatus(tenantId(tenant), id, change.status());
    }
}
