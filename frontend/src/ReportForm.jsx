import { useRef, useState } from "react";
import Icon from "./Icon";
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
  onBack,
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
    if (busy || sending.current) return;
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
      const report = await request(tenant, "", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setDraft(blankDraft);
      onSubmitted(report);
    } catch (error) {
      setNotice(error.message);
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
    <section className="form-page" aria-labelledby="form-heading">
      <button
        className="back-link"
        type="button"
        onClick={onBack}
        disabled={busy}
      >
        <Icon name="back" />
        Back to queue
      </button>
      <div className="form-heading">
        <h1 id="form-heading">New report</h1>
        <p>
          Submitting to <strong>{stores[tenant]}</strong>
        </p>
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
          <Icon name={expanded ? "down" : "plus"} />{" "}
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
          <div className="notice failure" role="alert">
            <Icon name="alert" />
            {notice}
          </div>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="quiet-button"
            onClick={onBack}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="primary-button" disabled={busy}>
            {busy && <Icon name="spinner" className="spin" />}
            {busy ? "Submitting…" : "Submit report"}
          </button>
        </div>
      </form>
    </section>
  );
}
