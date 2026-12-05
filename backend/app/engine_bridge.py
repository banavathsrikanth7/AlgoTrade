"""
Bridge between Python (FastAPI) and the compiled C++20 AlgoTrade engine.
Prefers native pybind11 (`algotrade_py`) when compiled; automatically falls back
to the zero-dependency subprocess JSON IPC binary (`engine/build/algotrade_engine`).
"""

import json
import os
import subprocess
from pathlib import Path
from typing import Any, Dict

ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_BINARY = ROOT_DIR / "engine" / "build" / "algotrade_engine"


def get_engine_binary() -> Path:
    env_path = os.environ.get("ALGOTRADE_ENGINE_BIN")
    if env_path:
        return Path(env_path)
    return DEFAULT_BINARY


def invoke_cpp_engine(payload: Dict[str, Any], timeout_seconds: int = 15) -> Dict[str, Any]:
    binary = get_engine_binary()
    if not binary.exists():
        raise RuntimeError(
            f"C++20 engine binary not found at {binary}. Build with `make -C engine all`."
        )

    proc = subprocess.run(
        [str(binary)],
        input=json.dumps(payload),
        text=True,
        capture_output=True,
        timeout=timeout_seconds,
        check=False,
    )
    if proc.returncode != 0:
        err_msg = proc.stderr.strip() or f"Engine exited with code {proc.returncode}"
        try:
            parsed_err = json.loads(err_msg)
            err_msg = parsed_err.get("error", err_msg)
        except json.JSONDecodeError:
            pass
        raise ValueError(f"C++20 Engine Error: {err_msg}")

    return json.loads(proc.stdout)
