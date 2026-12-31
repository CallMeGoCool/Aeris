# Aeris

**Your local AI workspace. Your models. Your memory. Your control.**

Aeris is a local-first AI workspace built around locally hosted language models. It combines a modern chat interface with persistent conversations, project organisation, layered context and memory, web research, document creation, and an optional ComfyUI-powered Image Studio.

Aeris is designed to keep the workspace and its data under the user's control while allowing external services to be connected when needed.

## What Aeris includes

- **Local AI chat** — chat with models served by [Ollama](https://ollama.com/), with streaming responses and model-aware capabilities.
- **Conversation workspace** — persistent chat history, search, navigation, message actions, and project organisation.
- **Memory and context** — conversation summaries, context selection, memory extraction and retrieval, and background maintenance.
- **Assistants, tools and skills** — configurable assistant profiles and capability-oriented workflows.
- **Web research** — optional search-provider integrations and bounded webpage reading.
- **Document creation** — structured document blueprints and deterministic export to supported formats.
- **Image Studio** — optional image generation and editing through [ComfyUI](https://github.com/comfyanonymous/ComfyUI).
- **Multimodal attachments** — supported document, image, audio and video inputs, subject to optional dependencies and local model availability.

## Project status

This repository begins with a snapshot of the Aeris implementation that was developed and tested inside the Kestrel project. The independent repository is now the home for the standalone product track.

**Important:** this initial snapshot is not yet a one-click standalone distribution. The current development setup uses a separately installed Python environment, and local Ollama and optional ComfyUI services. We will progressively remove host-project assumptions, establish Aeris-owned configuration and data paths, bundle the Python runtime and dependencies, and build a proper installer.

The Kestrel-integrated copy remains in [Kestrel](https://github.com/CallMeGoCool/Kestrel). Kestrel-specific integrations (for example, Remotion workflows) belong there rather than in this standalone codebase.

## Architecture

```text
Aeris/
├── backend/       # FastAPI application, model integration, memory and services
├── frontend/      # React + TypeScript + Vite workspace
├── config/        # Application configuration
├── docs/          # Architecture, product and operations documentation
├── skills/        # Built-in skill definitions
├── scripts/       # Development and maintenance scripts
├── MEMORY_V1.md   # Memory subsystem design notes
└── README_MAIN.md # Product constitution and broader product specification
```

The backend uses FastAPI and SQLite. The frontend is a React application built with TypeScript and Vite.

## Requirements

For the current development snapshot:

- Windows 10/11 (primary development target).
- Python 3.11 or newer.
- Node.js 20 or newer and npm.
- [Ollama](https://ollama.com/) for local language models.
- [ComfyUI](https://github.com/comfyanonymous/ComfyUI) only when Image Studio is enabled.
- API credentials for whichever web-search providers you choose to use.

Python, Node.js and the optional services are currently installed separately. Embedded Python and packaged dependencies are part of the standalone roadmap, not yet included.

## Development setup

### 1. Backend

Open PowerShell in the repository root:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

Optional dependencies:

```powershell
python -m pip install -r requirements-attachments.txt
python -m pip install -r requirements-file-creation.txt
```

Start the API:

```powershell
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

### 2. Frontend

In a second PowerShell window, from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite.

### 3. Configuration

The backend reads local service configuration from environment variables. The example file at `backend/.env.example` documents the supported provider keys and local service URLs. Never commit real API keys, tokens, or personal `.env` files.

The first standalone hardening milestone will move provider credentials and configuration fully under Aeris-owned paths, with a clear precedence model and safe defaults. Until then, review the current configuration-loading implementation before running the app outside its original development environment.

## Tests and build

From `backend/`:

```powershell
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

From `frontend/`:

```powershell
npm ci
npm run build
```

The initial Kestrel-integrated snapshot passed its backend test suite (422 passed, 2 skipped) and frontend TypeScript/production build checks before being copied here. Those results are a baseline, not a claim that this new repository has already run its own CI.

## Documentation

Start with [the technical documentation index](docs/README.md). It links to:

- system architecture and product boundaries;
- context lifecycle and memory;
- models, assistants, tools and skills;
- multimodal attachments;
- Image Studio and ComfyUI;
- document blueprints;
- persistence, operations and development status;
- product vision and roadmap.

## Roadmap

The standalone track will focus on:

1. Removing Kestrel/host-workspace assumptions.
2. Establishing Aeris-owned configuration, credentials, storage and logs.
3. Providing a reliable launcher and service lifecycle.
4. Bundling an embedded Python runtime and required dependencies.
5. Building a Windows installer, upgrade path and clean-machine test process.
6. Keeping optional integrations (Ollama, ComfyUI and web providers) configurable.

## Project boundaries

Aeris is the independent local AI workspace. Kestrel is a separate project that can integrate Aeris and add ecosystem-specific capabilities. Shared improvements should be deliberately ported between repositories; changes should not silently introduce dependencies on the other project.

---

**Repository:** [CallMeGoCool/Aeris](https://github.com/CallMeGoCool/Aeris)  
**Integrated sibling project:** [CallMeGoCool/Kestrel](https://github.com/CallMeGoCool/Kestrel)
