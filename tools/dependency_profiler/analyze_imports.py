"""Convert an Aeris runtime import JSONL log into dependency reports."""
from __future__ import annotations

import argparse
import importlib.metadata
import json
import sys
from collections import defaultdict
from pathlib import Path


def load_records(path: Path):
    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            yield json.loads(line)
        except json.JSONDecodeError as exc:
            print(f"Warning: skipped malformed line {line_number}: {exc}", file=sys.stderr)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path, help="JSONL file produced by sitecustomize.py")
    parser.add_argument("--out", type=Path, default=None, help="Markdown report path")
    args = parser.parse_args()
    if not args.log.is_file():
        parser.error(f"Log file does not exist: {args.log}")

    records = list(load_records(args.log))
    requests = defaultdict(set)
    callers = defaultdict(set)
    loaded = {}
    starts = [r for r in records if r.get("type") == "profile_start"]
    for record in records:
        if record.get("type") in {"import_request", "import_module_request"}:
            name = str(record.get("module", "")).strip()
            if name:
                requests[name].add(record.get("type", "import_request"))
                if record.get("caller"):
                    callers[name].add(str(record["caller"]))
        elif record.get("type") == "loaded_module_snapshot":
            for module in record.get("modules", []):
                name = str(module.get("name", "")).strip()
                if name:
                    loaded[name] = module.get("origin")

    package_map = importlib.metadata.packages_distributions()
    all_names = set(requests) | set(loaded)
    roots = sorted({name.split(".", 1)[0] for name in all_names})
    stdlib = getattr(sys, "stdlib_module_names", set())
    package_rows = defaultdict(lambda: {"modules": set(), "origins": set(), "callers": set()})
    local_modules = []
    stdlib_modules = []

    for root in roots:
        names = sorted(name for name in all_names if name == root or name.startswith(root + "."))
        distributions = package_map.get(root, [])
        origins = {loaded[name] for name in names if loaded.get(name)}
        used_by = {caller for name in names for caller in callers.get(name, set())}
        if root in stdlib:
            stdlib_modules.extend(names)
        elif distributions:
            for dist in distributions:
                row = package_rows[dist]
                row["modules"].update(names)
                row["origins"].update(origins)
                row["callers"].update(used_by)
        else:
            local_modules.extend(names)

    report = [
        "# Aeris Runtime Dependency Report",
        "",
        f"- Log: {args.log}",
        f"- Python: {starts[-1].get('python', 'unknown') if starts else sys.version.split()[0]}",
        f"- Executable: {starts[-1].get('executable', sys.executable) if starts else sys.executable}",
        f"- Distinct imported top-level modules: {len(roots)}",
        "",
        "> This report shows only what was observed in this run. It is not proof that unobserved packages are unused.",
        "",
        "## Third-party distributions observed",
        "",
    ]
    if package_rows:
        report.extend(["| Distribution | Imported modules |", "|---|---:|"])
        for dist, row in sorted(package_rows.items(), key=lambda item: item[0].lower()):
            report.append(f"| {dist} | {len(row['modules'])} |")
    else:
        report.append("No third-party distributions could be mapped from the recorded imports.")

    report.extend(["", "## Imported module details", "", "| Top-level module | Distribution(s) | Loaded modules |", "|---|---|---:|"])
    for root in roots:
        distributions = package_map.get(root, [])
        names = [name for name in all_names if name == root or name.startswith(root + ".")]
        label = ", ".join(distributions) if distributions else ("Python standard library" if root in stdlib else "Unmapped / local")
        report.append(f"| {root} | {label} | {len(names)} |")

    report.extend(["", "## Local or unmapped modules", ""])
    report.extend(f"- {name}" for name in sorted(set(local_modules))[:250])
    if not local_modules:
        report.append("None detected.")
    report.extend(["", "## Standard-library modules observed", ""])
    report.extend(f"- {name}" for name in sorted(set(stdlib_modules))[:250])
    if not stdlib_modules:
        report.append("None detected.")

    output = args.out or args.log.with_name("aeris_dependency_report.md")
    output.write_text("\n".join(report) + "\n", encoding="utf-8")
    json_output = output.with_suffix(".json")
    serializable = {
        "python": starts[-1].get("python") if starts else None,
        "executable": starts[-1].get("executable", sys.executable) if starts else sys.executable,
        "third_party_distributions": {
            dist: {
                "modules": sorted(row["modules"]),
                "origins": sorted(row["origins"]),
                "callers": sorted(row["callers"]),
            }
            for dist, row in sorted(package_rows.items())
        },
        "import_requests": {name: sorted(types) for name, types in sorted(requests.items())},
        "loaded_modules": loaded,
        "local_or_unmapped_modules": sorted(set(local_modules)),
        "standard_library_modules": sorted(set(stdlib_modules)),
        "note": "Observed runtime imports only; combine with static analysis and feature coverage before removing dependencies.",
    }
    json_output.write_text(json.dumps(serializable, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Markdown report: {output}")
    print(f"JSON report:     {json_output}")
    print(f"Third-party distributions observed: {len(package_rows)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
