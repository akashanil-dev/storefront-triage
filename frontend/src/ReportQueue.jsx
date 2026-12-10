import { useRef, useState } from "react";
import Dropdown from "./Dropdown";
import Icon from "./Icon";
import {
  categories,
  emptyFilters,
  priorities,
  request,
  statuses,
  stores,
} from "./reports";

const formatDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const nextStatus = { OPEN: "IN_PROGRESS", IN_PROGRESS: "RESOLVED" };

function Status({ status }) {
  return (
    <span className={"chip " + status.toLowerCase()}>{statuses[status]}</span>
  );
}

function PriorityBadge({ priority, id }) {
  const label = priorities[priority];
  if (!label) return null;
  return (
    <span id={id} className="priority-badge" data-level={priority}>
      <span className="priority-meter" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {label} priority
    </span>
  );
}

function ReportDetail({ report, tenant, refresh, back }) {
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const next = nextStatus[report.status];
  const pending = report.triageState === "PENDING";
  const fallback = report.triageState === "FALLBACK";
  async function advance() {
    if (sending.current || applied === report.status) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await request(tenant, "/" + encodeURIComponent(report.id) + "/status", {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setApplied(report.status);
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <article className="detail-panel" aria-labelledby="detail-title">
      <button type="button" className="back-link mobile-back" onClick={back}>
        <Icon name="back" />
        Back to queue
      </button>
      <div className="detail-meta">
        <span>Report details</span>
        <span className="ref">#{report.id.slice(0, 8)}</span>
      </div>
      <h2 id="detail-title" tabIndex="-1">
        {report.title}
      </h2>
      <div className="detail-tags">
        {!pending && <PriorityBadge priority={report.priority} />}
        <Status status={report.status} />
        {!pending && <span>{categories[report.category]}</span>}
      </div>
      <section className="original">
        <h3>Original report</h3>
        <p>{report.description}</p>
        {report.reporterContact && (
          <p className="contact">Contact · {report.reporterContact}</p>
        )}
        {/^https?:\/\//i.test(report.pageUrl || "") && (
          <a href={report.pageUrl} target="_blank" rel="noreferrer">
            Open reported page <Icon name="external" />
          </a>
        )}
      </section>
      <section
        className={
          "triage " +
          (pending ? "pending" : fallback ? "fallback" : "classified")
        }
      >
        <h3>
          <Icon name={pending ? "clock" : fallback ? "flag" : "spark"} />
          {pending
            ? "Awaiting triage"
            : fallback
              ? "Manual review"
              : "AI summary"}
        </h3>
        <p>
          {pending
            ? "Your report is saved. Classification is in progress."
            : report.summary ||
              "Automatic triage was unavailable. Review the original report."}
        </p>
      </section>
      <div className="detail-footer">
        <time dateTime={report.createdAt}>
          Submitted {formatDate.format(new Date(report.createdAt))}
        </time>
        {next && (
          <button
            type="button"
            className="primary-button"
            disabled={busy || applied === report.status}
            onClick={advance}
          >
            {next === "RESOLVED" ? "Resolve" : "Start work"}
            <Icon
              name={
                busy ? "spinner" : next === "RESOLVED" ? "check" : "forward"
              }
              className={busy ? "spin" : ""}
            />
          </button>
        )}
      </div>
      {error && (
        <div role="alert" className="notice failure">
          <Icon name="alert" />
          {error}
        </div>
      )}
    </article>
  );
}

export default function ReportQueue({
  tenant,
  filters,
  setFilters,
  data,
  selected,
  selectReport,
  back,
}) {
  const filtered = Object.values(filters).some(Boolean);
  const clear = () => setFilters(emptyFilters);
  function selector(key, label, options, all) {
    return (
      <Dropdown
        label={label}
        options={{ "": all, ...options }}
        value={filters[key]}
        onChange={(value) => setFilters({ ...filters, [key]: value })}
      />
    );
  }
  return (
    <section aria-label="Reports">
      <div className="filters">
        {selector("category", "Category", categories, "All categories")}
        {selector("priority", "Priority", priorities, "All priorities")}
        {selector("status", "Status", statuses, "All statuses")}
        {filtered && (
          <button type="button" className="text-button" onClick={clear}>
            Clear filters
          </button>
        )}
        <button
          type="button"
          className="icon-button refresh"
          aria-label="Refresh reports"
          title="Refresh reports"
          disabled={data.loading}
          onClick={data.refresh}
        >
          <Icon name="refresh" className={data.loading ? "spin" : ""} />
        </button>
      </div>
      {data.error && (
        <div role="alert" className="notice failure">
          <Icon name="alert" />
          <span>{data.error}</span>
          <button type="button" onClick={data.refresh}>
            Retry
          </button>
        </div>
      )}
      {data.reports?.length ? (
        <div className="queue-layout">
          <ul
            key={data.filterKey}
            className="report-list"
            aria-label="Report list"
          >
            {data.reports.map((report) => (
              <li key={report.id}>
                <button
                  id={"row-" + report.id}
                  type="button"
                  className="report-row"
                  aria-label={report.title}
                  aria-describedby={
                    report.triageState !== "PENDING" &&
                    priorities[report.priority]
                      ? "priority-" + report.id
                      : undefined
                  }
                  aria-current={selected?.id === report.id ? "true" : undefined}
                  onClick={() => selectReport(report.id)}
                >
                  <span className="row-title">{report.title}</span>
                  {report.triageState !== "PENDING" && (
                    <PriorityBadge
                      id={"priority-" + report.id}
                      priority={report.priority}
                    />
                  )}
                  <span className="row-tags">
                    <Status status={report.status} />
                    {report.triageState === "PENDING" ? (
                      <span>Pending</span>
                    ) : (
                      <span>{categories[report.category]}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <ReportDetail
              key={selected.id}
              report={selected}
              tenant={tenant}
              refresh={data.refresh}
              back={back}
            />
          )}
        </div>
      ) : data.error ? null : data.reports === null || data.all === null ? (
        <div className="empty-state" role="status">
          <Icon name="spinner" className="spin" />
          Loading reports…
        </div>
      ) : (
        <div key={data.filterKey} className="empty-state">
          <span className="empty-icon">
            <Icon name={filtered ? "search" : "inbox"} />
          </span>
          <h2>{filtered ? "No matching reports" : "No reports yet"}</h2>
          <p>
            {filtered
              ? "Try a different category, priority or status."
              : "Reports for " +
                stores[tenant] +
                " will appear here once submitted."}
          </p>
          {filtered && (
            <button className="text-button" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      )}
    </section>
  );
}
