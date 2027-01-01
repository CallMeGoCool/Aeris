"""Opt-in runtime import recorder for Aeris dependency profiling."""
from __future__ import annotations

import atexit
import builtins
import importlib
import json
import os
import sys
import threading
import time
from pathlib import Path

_PROFILE_PATH = os.environ.get("AERIS_IMPORT_PROFILE")
if _PROFILE_PATH:
    _path = Path(_PROFILE_PATH).expanduser().resolve()
    _path.parent.mkdir(parents=True, exist_ok=True)
    _lock = threading.Lock()
    _seen: set[tuple[str, str]] = set()

    def _write(record: dict) -> None:
        try:
            with _lock:
                with _path.open("a", encoding="utf-8") as stream:
                    stream.write(json.dumps(record, ensure_ascii=False, default=str) + "\n")
        except Exception:
            # Profiling must never prevent Aeris from starting or importing.
            pass

    _original_import = builtins.__import__

    def _profiled_import(name, globals=None, locals=None, fromlist=(), level=0):
        caller = ""
        if globals:
            caller = str(globals.get("__file__", "") or globals.get("__name__", ""))
        key = (str(name), caller)
        if key not in _seen:
            _seen.add(key)
            _write({
                "type": "import_request",
                "module": str(name),
                "fromlist": [str(item) for item in (fromlist or ())],
                "caller": caller,
                "time": time.time(),
            })
        return _original_import(name, globals, locals, fromlist, level)

    builtins.__import__ = _profiled_import
    _original_import_module = importlib.import_module

    def _profiled_import_module(name, package=None):
        caller = ""
        try:
            frame = sys._getframe(1)
            caller = str(frame.f_globals.get("__file__", "") or frame.f_globals.get("__name__", ""))
        except Exception:
            pass
        key = (str(name), caller)
        if key not in _seen:
            _seen.add(key)
            _write({
                "type": "import_module_request",
                "module": str(name),
                "caller": caller,
                "time": time.time(),
            })
        return _original_import_module(name, package)

    importlib.import_module = _profiled_import_module

    def _snapshot_loaded_modules() -> None:
        modules = []
        for name, module in tuple(sys.modules.items()):
            if not name or module is None:
                continue
            spec = getattr(module, "__spec__", None)
            origin = getattr(spec, "origin", None) or getattr(module, "__file__", None)
            modules.append({"name": name, "origin": str(origin) if origin else None})
        _write({"type": "loaded_module_snapshot", "modules": modules, "time": time.time()})

    _write({
        "type": "profile_start",
        "python": sys.version,
        "executable": sys.executable,
        "prefix": sys.prefix,
        "pid": os.getpid(),
        "time": time.time(),
    })
    atexit.register(_snapshot_loaded_modules)
