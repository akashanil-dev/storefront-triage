import { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  LoaderCircle,
  Plus,
  Send,
  SquarePen,
} from "lucide-react";
import { request, stores } from "./reports";

export const blankDraft = {
  title: "",
  description: "",
  reporterContact: "",
  pageUrl: "",
};

function validate(draft) {
  const errors = {};
  if (!draft.title.trim()) errors.title = "Enter a title for this report.";
  if (!draft.description.trim())
    errors.description = "Describe what happened or what could improve.";
  if (draft.pageUrl.trim()) {
    try {
      const url = new URL(draft.pageUrl.trim());
      if (
        !["http:", "https:"].includes(url.protocol) ||
        !/^https?:\/\//i.test(draft.pageUrl.trim())
      )
        throw new Error();
    } catch {
      errors.pageUrl = "Enter a full URL starting with http:// or https://.";
    }
  }
  return errors;
}

export default function ReportForm({
  tenant,
  draft,
  setDraft,
  busy,
  setBusy,
  onSubmitted,
}) {
  const [expanded, setExpanded] = useState(
    Boolean(draft.reporterContact || draft.pageUrl),
  );
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const sending = useRef(false);

  function change(name, value) {
    setDraft({ ...draft, [name]: value });
    setErrors((current) => ({ ...current, [name]: undefined }));
    setNotice(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (sending.current) return;
    const problems = validate(draft);
    setErrors(problems);
    setNotice(null);
    const firstProblem = Object.keys(problems)[0];
    if (firstProblem) {
      if (firstProblem === "pageUrl") setExpanded(true);
      requestAnimationFrame(() =>
        document.getElementById("field-" + firstProblem)?.focus(),
      );
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(draft)
          .map(([key, value]) => [key, value.trim()])
          .filter(([, value]) => value),
      );
      await request(tenant, "", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setDraft(blankDraft);
      setExpanded(false);
      setNotice({
        ok: true,
        text: "Report submitted to " + stores[tenant] + ".",
      });
      onSubmitted();
    } catch (error) {
      setNotice({ ok: false, text: error.message });
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }

  function field(name, label, placeholder, maxLength, multiline = false) {
    const props = {
      id: "field-" + name,
      name,
      maxLength,
      placeholder,
      value: draft[name],
      disabled: busy,
      required: name === "title" || name === "description",
      onChange: (event) => change(name, event.target.value),
      "aria-invalid": Boolean(errors[name]),
      "aria-describedby": errors[name] ? name + "-error" : undefined,
    };
    return (
      <div className="field">
        <label htmlFor={props.id}>{label}</label>
        {multiline ? (
          <textarea {...props} rows="4" />
        ) : (
          <input {...props} type={name === "pageUrl" ? "url" : "text"} />
        )}
        {errors[name] && (
          <span id={name + "-error"} className="field-error">
            {errors[name]}
          </span>
        )}
      </div>
    );
  }

  return (
    <section
      className="panel form-panel"
      aria-labelledby="form-heading"
      id="new-report"
    >
      <div className="form-heading">
        <div className="section-title">
          <SquarePen aria-hidden="true" />
          <h2 id="form-heading">Submit a report</h2>
        </div>
        <p>Flag an issue or suggest an improvement.</p>
      </div>
      <form onSubmit={submit} noValidate>
        {field("title", "Title", "e.g. Booking receipt never arrived", 160)}
        {field(
          "description",
          "Description",
          "What happened? What did you expect?",
          4000,
          true,
        )}
        <button
          type="button"
          className="optional-toggle"
          disabled={busy}
          aria-expanded={expanded}
          aria-controls="report-extras"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronDown /> : <Plus />}{" "}
          {expanded ? "Hide optional details" : "Add optional details"}
        </button>
        <div id="report-extras" hidden={!expanded}>
          {field(
            "reporterContact",
            "Reporter contact",
            "Email, phone, or preferred contact",
            240,
          )}
          {field("pageUrl", "Page URL", "https://", 2048)}
        </div>
        {notice && (
          <div
            className={"notice " + (notice.ok ? "success" : "failure")}
            role={notice.ok ? "status" : "alert"}
          >
            {notice.ok ? <Check /> : <AlertCircle />}
            {notice.text}
          </div>
        )}
        <button type="submit" className="submit-button" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle className="spin" />
              Submitting…
            </>
          ) : (
            <>
              Submit report
              <Send />
            </>
          )}
        </button>
      </form>
    </section>
  );
}
