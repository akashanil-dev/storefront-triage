import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  ExternalLink,
  Flag,
  Inbox,
  ListFilter,
  LoaderCircle,
  RefreshCw,
  SearchX,
  Sparkles,
  Tag,
} from "lucide-react";
import { categories, priorities, request, statuses } from "./reports";

const formatDate = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const nextStatus = { OPEN: "IN_PROGRESS", IN_PROGRESS: "RESOLVED" };

function ReportCard({ report, tenant, refresh }) {
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdate, setLastUpdate] = useState(null);
  const next = nextStatus[report.status];
  const pending = report.triageState === "PENDING";
  const fallback = report.triageState === "FALLBACK";
  const pageLink = /^https?:\/\//i.test(report.pageUrl || "")
    ? report.pageUrl
    : null;
  async function advance() {
    setUpdating(true);
    setError("");
    try {
      await request(tenant, "/" + encodeURIComponent(report.id) + "/status", {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setLastUpdate(report.status);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
      refresh();
    }
  }
  return (
    <article className="report">
      <div className="report-top">
        <span className="report-ref">#{report.id.slice(0, 8)}</span>
        <span className={"status-chip " + report.status.toLowerCase()}>
          <i />
          {statuses[report.status]}
        </span>
      </div>
      <h3>{report.title}</h3>
      {pending ? (
        <div className="pending-note">
          <CircleDashed />
          <span>Awaiting triage</span>
        </div>
      ) : (
        <>
          <div className="classification">
            <span>
              <Tag />
              {categories[report.category]}
            </span>
            <span className={"priority " + report.priority?.toLowerCase()}>
              <Flag />
              {priorities[report.priority]} priority
            </span>
          </div>
          <div className={"summary " + (fallback ? "fallback" : "")}>
            <div>
              {fallback ? <Flag /> : <Sparkles />}
              <b>{fallback ? "Manual review" : "AI summary"}</b>
            </div>
            <p>
              {report.summary ||
                "Automatic triage was unavailable. Review the report manually."}
            </p>
          </div>
        </>
      )}
      <div className="report-bottom">
        <details className="report-details">
          <summary>
            <ChevronRight />
            Report details
          </summary>
          <div className="detail-body">
            <p>{report.description}</p>
            {report.reporterContact && (
              <p>
                <strong>Contact</strong> {report.reporterContact}
              </p>
            )}
            {pageLink && (
              <a href={pageLink} target="_blank" rel="noopener noreferrer">
                {pageLink}
                <ExternalLink />
              </a>
            )}
            <time dateTime={report.createdAt}>
              Submitted {formatDate.format(new Date(report.createdAt))}
            </time>
          </div>
        </details>
        {next && (
          <button
            className="status-button"
            onClick={advance}
            disabled={updating || lastUpdate === report.status}
          >
            {updating ? (
              <LoaderCircle className="spin" />
            ) : next === "RESOLVED" ? (
              <Check />
            ) : (
              <ArrowRight />
            )}
            {next === "RESOLVED" ? "Resolve" : "Start work"}
          </button>
        )}
      </div>
      {error && (
        <div role="alert" className="notice failure">
          <AlertCircle />
          {error}
        </div>
      )}
    </article>
  );
}

function EmptyQueue({ filtered, store, clear }) {
  return (
    <div className="empty-state">
      {filtered ? (
        <div className="empty-search">
          <SearchX />
        </div>
      ) : (
        <div className="paper-art" aria-hidden="true">
          <div className="paper back" />
          <div className="paper front">
            <i />
            <i />
            <i />
          </div>
          <div className="inbox-tray">
            <span />
          </div>
        </div>
      )}
      <h3>{filtered ? "No matching reports" : "No reports yet"}</h3>
      <p>
        {filtered
          ? "Try adjusting the filters to see more reports."
          : "Reports for " + store + " will appear here once submitted."}
      </p>
      {filtered && (
        <button onClick={clear} className="text-button">
          Clear filters
        </button>
      )}
    </div>
  );
}

export default function ReportQueue({
  store,
  tenant,
  filters,
  setFilters,
  data,
  clear,
}) {
  const filtered = Object.values(filters).some(Boolean);
  function selector(key, label, options, all) {
    return (
      <label className={"filter-select " + (filters[key] ? "chosen" : "")}>
        <select
          value={filters[key]}
          aria-label={label}
          onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
        >
          <option value="">{all}</option>
          {Object.entries(options).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
    );
  }
  return (
    <section className="panel queue-panel" aria-labelledby="queue-heading">
      <div className="queue-heading">
        <div className="section-title">
          <Inbox aria-hidden="true" />
          <h2 id="queue-heading">Report queue</h2>
        </div>
        <button
          aria-label="Refresh reports"
          title="Refresh reports"
          className="refresh-button"
          disabled={data.loading}
          onClick={data.refresh}
        >
          <RefreshCw className={data.loading ? "spin" : ""} />
        </button>
      </div>
      <div className="filters">
        <ListFilter className="filter-icon" aria-hidden="true" />
        {selector("category", "Category", categories, "All categories")}
        {selector("priority", "Priority", priorities, "All priorities")}
        {selector("status", "Status", statuses, "All statuses")}
        {filtered && (
          <button className="clear-button" onClick={clear}>
            Clear<span className="sr-only"> filters</span>
          </button>
        )}
      </div>
      {data.error && (
        <div role="alert" className="notice failure queue-alert">
          <AlertCircle />
          <span>{data.error}</span>
          <button onClick={data.refresh}>Retry</button>
        </div>
      )}
      {data.reports?.length > 0 ? (
        <div className="reports-list">
          {data.reports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              tenant={tenant}
              refresh={data.refresh}
            />
          ))}
        </div>
      ) : data.error ? null : data.reports === null ? (
        <div className="loading-state" role="status">
          <LoaderCircle className="spin" />
          Loading reports…
        </div>
      ) : (
        <EmptyQueue filtered={filtered} store={store} clear={clear} />
      )}
    </section>
  );
}
