#!/usr/bin/env python3
"""Publish only fresh Gradle instrumentation XML, never repository receipts."""
import argparse
import hashlib
import json
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

CLASS = "com.tgg.maps.TggMapsInstrumentedTest"

def collect(build_dir, output_dir, minimum=6):
    build_dir, output_dir = Path(build_dir), Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=False)
    reports, identities, digest_set = [], set(), set()
    totals = dict(tests=0, failures=0, errors=0, skipped=0)
    for path in sorted(build_dir.rglob("TEST-*.xml")):
        # A build may also contain JVM unit results. Restrict to instrumentation output.
        rel = path.relative_to(build_dir)
        if "androidtest-results" not in str(rel).lower():
            continue
        data = path.read_bytes()
        root = ET.fromstring(data)
        if root.tag != "testsuite":
            continue
        cases = root.findall("testcase")
        if not any(case.get("classname") == CLASS for case in cases):
            continue
        digest = hashlib.sha256(data).hexdigest()
        if digest in digest_set:
            continue
        digest_set.add(digest)
        destination = f"result-{len(reports)+1}.xml"
        shutil.copyfile(path, output_dir / destination)
        reports.append({"source": str(rel), "file": destination, "sha256": digest})
        for key in totals:
            totals[key] += int(root.attrib.get(key, "0"))
        identities.update((case.get("classname"), case.get("name")) for case in cases)
    passed = (
        totals["tests"] >= minimum
        and len(identities) >= minimum
        and totals["failures"] == totals["errors"] == totals["skipped"] == 0
    )
    summary = {"schema": "tgg.maps.instrumentation.v1", **totals,
               "unique_tests": len(identities), "minimum_tests": minimum,
               "status": "PASS" if passed else "FAIL", "reports": reports}
    (output_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return summary

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-dir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--min-tests", type=int, default=6)
    args = parser.parse_args()
    if args.min_tests < 1:
        parser.error("--min-tests must be positive")
    summary = collect(args.build_dir, args.output, args.min_tests)
    print(json.dumps(summary))
    return 0 if summary["status"] == "PASS" else 1

if __name__ == "__main__":
    raise SystemExit(main())
