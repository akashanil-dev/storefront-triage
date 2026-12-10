import { useEffect, useState } from "react";

export const stores = {
  "temple-padmanabha": "Temple Padmanabha",
  "twilight-by-twinkle": "Twilight by Twinkle",
  "kerala-spices": "Kerala Spices",
};
export const categories = {
  BUG: "Bug",
  UI_FRICTION: "UI friction",
  FEATURE_REQUEST: "Feature request",
  BOOKING_PAYMENT: "Booking / payment",
  OTHER: "Other",
  UNCATEGORIZED: "Uncategorized",
};
export const priorities = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };
export const statuses = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
};
export const emptyFilters = { category: "", priority: "", status: "" };

export async function request(tenant, path = "", options = {}) {
  let response;
  try {
    response = await fetch("/api/reports" + path, {
      ...options,
      headers: {
        "X-Tenant-Id": tenant,
        ...(options.body && { "Content-Type": "application/json" }),
      },
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Could not reach the server. Check your connection and try again.",
    );
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(
      problem?.message ||
        "The server could not complete this request. Please try again.",
    );
  }
  return response.json();
}

export function useReports(tenant, filters) {
  const [snapshot, setSnapshot] = useState({
    query: null,
    all: null,
    reports: [],
    error: "",
    loading: true,
  });
  const [revision, setRevision] = useState(0);
  const activeFilters = Object.entries(filters).filter(([, value]) => value);
  const query = new URLSearchParams(activeFilters).toString();

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let hasPending = false;
    async function load() {
      setSnapshot((old) => ({ ...old, loading: true, error: "" }));
      try {
        const options = { signal: controller.signal };
        const allRequest = request(tenant, "", options);
        const [all, reports] = await Promise.all([
          allRequest,
          query ? request(tenant, "?" + query, options) : allRequest,
        ]);
        if (controller.signal.aborted) return;
        hasPending = all.some((report) => report.triageState === "PENDING");
        setSnapshot({ query, all, reports, error: "", loading: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        setSnapshot((old) => ({
          ...old,
          error: error.message,
          loading: false,
        }));
      }
      if (hasPending && !controller.signal.aborted)
        timer = setTimeout(load, 2500);
    }
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [tenant, query, revision]);

  return {
    ...snapshot,
    filterKey: query,
    // Keep the new filter usable while the server verifies the latest results.
    reports:
      snapshot.query === query
        ? snapshot.reports
        : (snapshot.all?.filter((report) =>
            activeFilters.every(([field, value]) => report[field] === value),
          ) ?? null),
    refresh: () => setRevision((current) => current + 1),
  };
}
