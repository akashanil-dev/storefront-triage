import { useLayoutEffect, useRef, useState } from "react";
import { statuses } from "./reports";

const labels = { "": "All", ...statuses };

export default function StatusTabs({ value, reports, onChange }) {
  const group = useRef(null);
  const selected = useRef(null);
  const [indicator, setIndicator] = useState(null);

  useLayoutEffect(() => {
    const container = group.current;
    const button = selected.current;
    function align() {
      const rect = button.getBoundingClientRect();
      if (!rect.width) return;
      const left = rect.left - container.getBoundingClientRect().left;
      setIndicator((previous) =>
        previous?.left === left && previous.width === rect.width
          ? previous
          : { left, width: rect.width },
      );
    }
    align();
    // A count or a late-loading font can move the selected button's neighbors.
    const observer = new ResizeObserver(align);
    observer.observe(container);
    container
      .querySelectorAll("button")
      .forEach((tab) => observer.observe(tab));
    return () => observer.disconnect();
  }, [value]);

  return (
    <div
      ref={group}
      className="status-tabs"
      role="group"
      aria-label="Storefront report totals"
    >
      {Object.entries(labels).map(([status, label]) => {
        const count = status
          ? reports?.filter((report) => report.status === status).length
          : reports?.length;
        return (
          <button
            type="button"
            key={status}
            ref={value === status ? selected : null}
            aria-pressed={value === status}
            aria-label={`Show ${status ? label.toLowerCase() : "total reports"}${count == null ? "" : ", " + count}`}
            onClick={() => onChange(status)}
          >
            {label}
            <span className="count">{count ?? "—"}</span>
          </button>
        );
      })}
      {indicator && (
        <span
          aria-hidden="true"
          className="status-indicator"
          style={{
            width: indicator.width,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      )}
    </div>
  );
}
