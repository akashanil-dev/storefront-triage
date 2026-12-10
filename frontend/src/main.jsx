import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import Dropdown from "./Dropdown";
import Icon from "./Icon";
import ThemeToggle from "./ThemeToggle";
import ReportForm, { blankDraft } from "./ReportForm";
import ReportQueue from "./ReportQueue";
import { emptyFilters, statuses, stores, useReports } from "./reports";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/outfit";
import "./styles.css";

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
          Relay
        </div>
        <div className="header-tools">
          <span className="store-label">Active storefront</span>
          <Dropdown
            label="Active storefront"
            options={stores}
            value={tenant}
            onChange={select}
            disabled={busy}
            align="end"
          />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

function Workspace({
  tenant,
  draft,
  setDraft,
  busy,
  setBusy,
  route,
  navigate,
  back,
}) {
  const [filters, setFilters] = useState(emptyFilters);
  const [selectedId, setSelectedId] = useState(null);
  const [message, setMessage] = useState("");
  const opener = useRef(null);
  const [focusTarget, setFocusTarget] = useState(null);
  const data = useReports(tenant, filters);
  const form = route === "#new-report";
  const detailId = route.startsWith("#report/") ? route.slice(8) : null;
  const currentId = detailId || selectedId;
  const selected =
    data.reports?.find((item) => item.id === currentId) || data.reports?.[0];
  const previousRoute = useRef(null);

  useLayoutEffect(() => {
    if (form && route !== previousRoute.current)
      document.getElementById("field-title")?.focus();
    else if (detailId && selected?.id === detailId)
      document.getElementById("detail-title")?.focus();
    else if (!route && previousRoute.current) {
      const row = document.getElementById("row-" + selectedId);
      (previousRoute.current === "#new-report"
        ? opener.current
        : row || opener.current
      )?.focus();
    }
    previousRoute.current = route;
  }, [route, form, detailId, selected?.id, selectedId]);

  useEffect(() => {
    if (
      detailId &&
      data.reports &&
      !data.reports.some((r) => r.id === detailId)
    )
      navigate("", true);
  }, [detailId, data.reports, navigate]);

  useEffect(() => {
    if (!focusTarget || !data.reports?.some((item) => item.id === focusTarget))
      return;
    document.getElementById("row-" + focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget, data.reports]);

  function submitted(report) {
    setSelectedId(report.id);
    setFocusTarget(report.id);
    setFilters(emptyFilters);
    setMessage("Report submitted to " + stores[tenant] + ".");
    navigate("", true);
    data.refresh();
  }
  function selectReport(id) {
    setSelectedId(id);
    if (window.matchMedia("(max-width: 760px)").matches)
      navigate("#report/" + id);
    else if (detailId) navigate("", true);
  }
  return (
    <main
      id="workspace"
      tabIndex="-1"
      className={detailId ? "reading-report" : ""}
    >
      {form ? (
        <ReportForm
          tenant={tenant}
          draft={draft}
          setDraft={setDraft}
          busy={busy}
          setBusy={setBusy}
          onSubmitted={submitted}
          onBack={back}
        />
      ) : (
        <>
          <div className="queue-intro">
            <div className="workspace-heading">
              <h1>Report queue</h1>
              <a
                ref={opener}
                href="#new-report"
                className="primary-button"
                onClick={(e) => {
                  e.preventDefault();
                  setMessage("");
                  navigate("#new-report");
                }}
              >
                <Icon name="plus" />
                New report
              </a>
            </div>
            <div
              className="status-tabs"
              role="group"
              aria-label="Storefront report totals"
            >
              {Object.entries({ "": "All", ...statuses }).map(
                ([status, label]) => {
                  const count = status
                    ? data.all?.filter((r) => r.status === status).length
                    : data.all?.length;
                  return (
                    <button
                      type="button"
                      key={status}
                      aria-pressed={filters.status === status}
                      aria-label={`Show ${status ? label.toLowerCase() : "total reports"}${count == null ? "" : ", " + count}`}
                      onClick={() =>
                        setFilters(
                          status ? { ...filters, status } : emptyFilters,
                        )
                      }
                    >
                      {label}
                      <span className="count">{count ?? "—"}</span>
                    </button>
                  );
                },
              )}
            </div>
          </div>
          {message && (
            <p className="notice success" role="status">
              <Icon name="check" />
              {message}
            </p>
          )}
          <ReportQueue
            tenant={tenant}
            filters={filters}
            setFilters={setFilters}
            data={data}
            selected={selected}
            selectReport={selectReport}
            back={back}
          />
        </>
      )}
    </main>
  );
}

function App() {
  const [tenant, setTenant] = useState("temple-padmanabha");
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  const [route, setRoute] = useState(() => window.location.hash);
  useEffect(() => {
    const update = () => setRoute(window.location.hash);
    window.addEventListener("popstate", update);
    window.addEventListener("hashchange", update);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener("hashchange", update);
    };
  }, []);
  const navigate = useCallback((hash, replace = false) => {
    const url = window.location.pathname + window.location.search + hash;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState({ relayView: true }, "", url);
    setRoute(hash);
  }, []);
  function back() {
    if (window.history.state?.relayView) window.history.back();
    else navigate("", true);
  }
  return (
    <>
      <a
        className="skip-link"
        href="#workspace"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("workspace")?.focus();
        }}
      >
        Skip to workspace
      </a>
      <Header
        tenant={tenant}
        busy={busy}
        select={(id) => {
          if (id !== tenant && route.startsWith("#report/")) navigate("", true);
          setTenant(id);
        }}
      />
      <Workspace
        key={tenant}
        tenant={tenant}
        draft={drafts[tenant] || blankDraft}
        setDraft={(draft) => setDrafts((all) => ({ ...all, [tenant]: draft }))}
        busy={busy}
        setBusy={setBusy}
        route={route}
        navigate={navigate}
        back={back}
      />
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
