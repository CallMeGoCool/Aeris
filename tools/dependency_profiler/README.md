# Aeris Dependency Profiler

An opt-in runtime import recorder for measuring which Python modules Aeris loads
while you exercise the application. It does not install packages, modify the
environment, or change Aeris application code.

## 1. Start a profiling run (Windows PowerShell)

Open PowerShell in the Aeris backend directory and activate the same Python
environment you normally use to run Aeris.

~~~powershell
# Make sitecustomize.py load automatically at Python startup.
$env:PYTHONPATH = "$(Resolve-Path ..\tools\dependency_profiler);$env:PYTHONPATH"

# Start a fresh profiling log outside the repository.
$env:AERIS_IMPORT_PROFILE = "$env:TEMP\aeris-import-profile.jsonl"
Remove-Item $env:AERIS_IMPORT_PROFILE -ErrorAction SilentlyContinue

# Start the backend (only if one is not already running).
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
~~~

If Aeris is normally started by a project launcher, use that launch command
instead, but ensure the two environment variables above are inherited by the
Python backend process. Do not start a second backend on the same port.

## 2. Exercise Aeris

While the profiled backend is running, use the application normally. Cover the
features you want included in the portable build:

- Startup, model listing, chat, streaming, and conversation history
- Projects, project chats, and memory
- Web search and web page reading
- Upload and preview of representative document types
- Generated documents (PDF, DOCX, XLSX, CSV)
- Image Studio / ComfyUI, if it is part of the intended build
- Audio, video, and transcription features you intend to ship

Use the feature, not just its settings page. For integrations, test enabled and
disabled paths where practical.

When finished, stop the backend with Ctrl+C so the profiler can write its final
loaded-module snapshot.

## 3. Generate the report

From the backend directory, run:

~~~powershell
python ..\tools\dependency_profiler\analyze_imports.py "$env:TEMP\aeris-import-profile.jsonl"
~~~

The script writes aeris_dependency_report.md and aeris_dependency_report.json
next to the log by default.

## Important interpretation notes

- A package appearing in the report means it was observed in this run; it does
  not necessarily mean every feature needs it.
- A package missing from the report may still be needed by a feature you did not
  exercise, a platform-specific path, a plugin, or a delayed import.
- The profiler records imports in the Python backend process. It does not
  automatically profile external processes such as Ollama or ComfyUI.
- The report maps imported top-level modules to installed distributions using
  the active Python environment's package metadata. Some distributions expose
  differently named import packages; unmapped entries need manual review.
- Compare the report with static source imports and run the test suite before
  removing anything. Keep optional feature dependencies in separate requirement
  files where appropriate.
- This is diagnostic tooling; it does not belong in the final portable runtime.
