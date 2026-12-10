"""Exercise the running stack. Default expects no LLM key; --mock expects the mock Compose override."""
import argparse
import json
import time
import uuid
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8385")
    parser.add_argument("--mock", action="store_true")
    args = parser.parse_args()
    tenant = f"smoke-{uuid.uuid4().hex[:12]}"

    def call(method, path="", *, storefront=tenant, body=None, expected=200):
        headers = {"Content-Type": "application/json"}
        if storefront is not None:
            headers["X-Tenant-Id"] = storefront
        request = Request(args.url + "/api/reports" + path, headers=headers, method=method,
                          data=json.dumps(body).encode() if body is not None else None)
        try:
            response = urlopen(request, timeout=12)
        except HTTPError as exc:
            response = exc
        with response:
            result = json.load(response)
            require(response.status == expected, f"{method} {path}: HTTP {response.status} {result}")
            if expected >= 400:
                require(result.get("code") and result.get("message"), f"Missing JSON error: {result}")
            return result

    def create(title):
        return call("POST", body={"title": title, "description": "Booking spinner stays visible."},
                    expected=201)

    def wait_for(report_id):
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline:
            report = next(r for r in call("GET") if r["id"] == report_id)
            if report["triageState"] != "PENDING":
                return report
            time.sleep(.2)
        raise AssertionError("Triage did not complete")

    call("GET", storefront=None, expected=400)
    call("POST", body={"title": " ", "description": "Checkout issue"}, expected=400)
    call("POST", body={"title": "Missing details", "description": "  "}, expected=400)
    call("POST", body={"title": "URL", "description": "Issue", "pageUrl": "invalid"}, expected=400)
    call("GET", "?priority=URGENT", expected=400)
    print("PASS 1: Missing tenant, blank fields, bad URL and invalid filter return JSON 400.")

    saved = create("slow-success" if args.mock else "Checkout keeps spinning")
    require(saved["triageState"] == "PENDING" and saved["status"] == "OPEN", "Unexpected initial state")
    rid = saved["id"]
    status_path = f"/{rid}/status"
    require(call("GET", storefront=tenant + "-other") == [], "Unexpected reports in second storefront")
    call("PATCH", status_path, storefront=tenant + "-other", body={"status": "IN_PROGRESS"}, expected=404)
    require(call("GET")[0]["status"] == "OPEN", "Wrong-tenant update changed report")
    print("PASS 2: Second storefront sees zero rows and receives 404 when updating the known ID.")

    result = wait_for(rid)
    expected = ("CLASSIFIED", "BOOKING_PAYMENT", "HIGH") if args.mock else ("FALLBACK", "UNCATEGORIZED", "MEDIUM")
    require(tuple(result[k] for k in ("triageState", "category", "priority")) == expected
            and result["summary"], f"Unexpected triage: {result}")
    print(f"PASS 3: Submission returned 201/PENDING, then the stored report reached {expected}.")

    call("PATCH", status_path, body={"status": "RESOLVED"}, expected=409)
    for next_status in ["IN_PROGRESS", "IN_PROGRESS", "RESOLVED"]:
        require(call("PATCH", status_path, body={"status": next_status})["status"] == next_status,
                "Status update did not persist")
    call("PATCH", status_path, body={"status": "OPEN"}, expected=409)
    print("PASS 4: Invalid jumps return 409; legal transitions and retry of the same transition succeed.")

    filters = urlencode({"category": expected[1], "priority": expected[2], "status": "RESOLVED"})
    require([r["id"] for r in call("GET", "?" + filters)] == [rid], "Combined filters missed report")
    require(call("GET", "?status=OPEN") == [], "Filter returned resolved report")
    print("PASS 5: Combined category, priority and status filters select the expected report.")

    if args.mock:
        for scenario in ("malformed", "unknown-category", "timeout", "provider-error"):
            record = wait_for(create(scenario)["id"])
            require((record["triageState"], record["category"], record["priority"]) ==
                    ("FALLBACK", "UNCATEGORIZED", "MEDIUM"), f"{scenario} failed: {record}")
            print(f"PASS: {scenario} produced a persistent fallback.")


if __name__ == "__main__":
    main()
