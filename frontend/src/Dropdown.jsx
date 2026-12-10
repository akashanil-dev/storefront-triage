import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Icon from "./Icon";

export default function Dropdown({
  label,
  options,
  value,
  onChange,
  disabled,
  align = "start",
}) {
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const list = useRef(null);
  const search = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState({});
  const entries = Object.entries(options);
  const selected = Math.max(
    0,
    entries.findIndex(([key]) => key === value),
  );

  function show(index = selected) {
    search.current.text = "";
    setActive(index);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function choose(index) {
    close();
    onChange(entries[index][0]);
  }

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const box = trigger.current.getBoundingClientRect();
      const width = Math.min(Math.max(190, box.width), window.innerWidth - 16);
      const left = Math.max(
        8,
        Math.min(
          align === "end" ? box.right - width : box.left,
          window.innerWidth - width - 8,
        ),
      );
      const below = window.innerHeight - box.bottom - 12;
      const above = box.top - 12;
      const up = below < list.current.scrollHeight && above > below;
      setPosition({
        width,
        left: left - box.left,
        maxHeight: Math.max(0, up ? above : below),
        ...(up ? { bottom: "calc(100% + 5px)" } : { top: "calc(100% + 5px)" }),
      });
    }
    place();
    const outside = (event) => {
      if (!root.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align]);

  useLayoutEffect(() => {
    if (!open) return;
    const option = list.current.children[active];
    option?.focus({ preventScroll: true });
    if (option) {
      const menu = list.current;
      if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
      if (
        option.offsetTop + option.offsetHeight >
        menu.scrollTop + menu.clientHeight
      )
        menu.scrollTop =
          option.offsetTop + option.offsetHeight - menu.clientHeight;
    }
  }, [open, active, position.maxHeight]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  function keyDown(event) {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    const last = entries.length - 1;
    if (key === "Tab") {
      if (open) close();
      return; // The browser advances from the trigger in either direction.
    }
    if (key === "Escape" && open) {
      event.preventDefault();
      close();
      return;
    }
    if (["Enter", " ", "ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
      event.preventDefault();
      if (key === "Enter" || key === " ") {
        if (open) choose(active);
        else show();
      } else if (key === "Home" || key === "End") {
        (open ? setActive : show)(key === "Home" ? 0 : last);
      } else if (!open) show();
      else
        setActive(
          Math.max(0, Math.min(last, active + (key === "ArrowDown" ? 1 : -1))),
        );
      return;
    }
    if (key.length !== 1) return;
    const now = Date.now();
    const typed =
      (now - search.current.time < 600 ? search.current.text : "") +
      key.toLowerCase();
    const prefix = [...typed].every((char) => char === typed[0])
      ? typed[0]
      : typed;
    const start = open ? active : selected;
    const offset = prefix.length === 1 ? 1 : 0;
    for (let i = 0; i <= last; i++) {
      const index = (start + offset + i) % entries.length;
      if (entries[index][1].toLowerCase().startsWith(prefix)) {
        event.preventDefault();
        if (open) setActive(index);
        else show(index);
        break;
      }
    }
    search.current = { text: typed, time: now };
  }

  return (
    <div
      className="dropdown"
      ref={root}
      onKeyDown={keyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="dropdown-trigger"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
      >
        <span className="dropdown-value">
          {value === "" ? label : options[value]}
        </span>
        <Icon name="down" />
      </button>
      {open && (
        <div
          id={id}
          role="listbox"
          aria-label={label}
          className="dropdown-menu"
          data-side={position.bottom ? "above" : "below"}
          style={position}
          ref={list}
        >
          {entries.map(([key, name], index) => (
            <div
              key={key}
              role="option"
              aria-selected={key === value}
              tabIndex={-1}
              className="dropdown-option"
              onClick={() => choose(index)}
            >
              {name}
              {key === value && <Icon name="check" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
