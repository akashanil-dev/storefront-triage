import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  CheckCheck,
  ChevronDown,
  CircleDot,
  Clock3,
  Layers,
  Plus,
  Store,
} from "lucide-react";
import ReportForm, { blankDraft } from "./ReportForm";
import ReportQueue from "./ReportQueue";
import { emptyFilters, stores, useReports } from "./reports";
import "./styles.css";

const metrics = [
  { name: "Total reports", icon: Layers, value: "", theme: "total" },
  { name: "Open", icon: CircleDot, value: "OPEN", theme: "open" },
  {
    name: "In progress",
    icon: Clock3,
    value: "IN_PROGRESS",
    theme: "progress",
  },
  { name: "Resolved", icon: CheckCheck, value: "RESOLVED", theme: "resolved" },
];

function Header({ tenant, select, busy }) {
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>Relay</span>
        </div>
        <span className="brand-context">Storefront operations</span>
        <label className="tenant-picker">
          <span className="store-icon">
            <Store aria-hidden="true" />
          </span>
          <span className="tenant-info">
            <span className="tenant-label">Active storefront</span>
            <span className="tenant-name">{stores[tenant]}</span>
          </span>
          <ChevronDown className="tenant-caret" aria-hidden="true" />
          <select
            aria-label="Active storefront"
            disabled={busy}
            value={tenant}
            onChange={(event) => select(event.target.value)}
          >
            {Object.entries(stores).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  );
}

function Workspace({ tenant, draft, setDraft, busy, setBusy }) {
  const [filters, setFilters] = useState(emptyFilters);
  const data = useReports(tenant, filters);
  function focusForm(event) {
    event.preventDefault();
    const field = document.getElementById("field-title");
    field.focus({ preventScroll: true });
    document.getElementById("new-report").scrollIntoView({ block: "nearest" });
  }
  return (
    <main>
      <div className="workspace-heading">
        <div>
          <h1>
            Triage workspace
            <span className="heading-stop" aria-hidden="true">
              .
            </span>
          </h1>
          <p>
            Track storefront issues and improvements from intake to resolution.
          </p>
        </div>
        <a href="#new-report" onClick={focusForm} className="new-button">
          <Plus />
          New report
        </a>
      </div>
      <div
        className="metrics"
        role="group"
        aria-label="Storefront report totals"
      >
        {metrics.map(({ name, icon: Icon, value, theme }) => {
          const count =
            data.all &&
            (value
              ? data.all.filter((report) => report.status === value).length
              : data.all.length);
          return (
            <button
              type="button"
              key={theme}
              className={"metric " + theme}
              aria-label={"Show " + name.toLowerCase()}
              aria-pressed={
                filters.status === value &&
                !filters.category &&
                !filters.priority
              }
              onClick={() => setFilters({ ...emptyFilters, status: value })}
            >
              <span className="metric-name">{name}</span>
              <span className="metric-icon">
                <Icon />
              </span>
              <strong>{count ?? "—"}</strong>
            </button>
          );
        })}
      </div>
      <div className="work-area">
        <ReportQueue
          store={stores[tenant]}
          tenant={tenant}
          filters={filters}
          setFilters={setFilters}
          data={data}
          clear={() => setFilters(emptyFilters)}
        />
        <ReportForm
          tenant={tenant}
          draft={draft}
          setDraft={setDraft}
          busy={busy}
          setBusy={setBusy}
          onSubmitted={data.refresh}
        />
      </div>
    </main>
  );
}

function App() {
  const [tenant, setTenant] = useState("temple-padmanabha");
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  return (
    <>
      <a className="skip-link" href="#workspace">
        Skip to workspace <ArrowRight />
      </a>
      <Header tenant={tenant} select={setTenant} busy={busy} />
      <div id="workspace">
        <Workspace
          key={tenant}
          tenant={tenant}
          draft={drafts[tenant] || blankDraft}
          setDraft={(draft) =>
            setDrafts((current) => ({ ...current, [tenant]: draft }))
          }
          busy={busy}
          setBusy={setBusy}
        />
      </div>
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
