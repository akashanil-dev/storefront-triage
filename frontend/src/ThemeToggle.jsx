import { useEffect, useState } from "react";
import Icon from "./Icon";

export default function ThemeToggle() {
  const [mode, setMode] = useState(
    () => document.documentElement.dataset.theme,
  );
  useEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      let choice;
      try {
        choice = localStorage.getItem("relay-theme");
      } catch {
        /* Storage is optional. */
      }
      setMode(
        choice === "dark" || choice === "light"
          ? choice
          : system.matches
            ? "dark"
            : "light",
      );
    }
    system.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      system.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
  }, [mode]);
  const next = mode === "dark" ? "light" : "dark";
  const label = "Use " + next + " mode";
  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      aria-label={label}
      title={label}
      onClick={() => {
        try {
          localStorage.setItem("relay-theme", next);
        } catch {
          /* This tab can still switch. */
        }
        setMode(next);
      }}
    >
      <Icon name="sun" className="theme-sun" />
      <Icon name="moon" className="theme-moon" />
    </button>
  );
}
