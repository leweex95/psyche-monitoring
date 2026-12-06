"""Loopback-only fixture execution and read-only benchmark report synchronization.

The trusted sibling Psyche checkout owns the workflow and connector. No n8n
webhooks, arbitrary commands, credentials, personal databases, or cloud calls.
"""
from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

BASE = "/psyche-monitoring/"
EXPERIMENT = "provider-reliability-fixture"
WORKFLOW_ID = "PsycheFixture001"
PLANNED = 18
MAX_FILE = 2_000_000
MAX_HISTORY = 200
MAX_HISTORY_BYTES = 8_000_000
RUN_ID = re.compile(r"n8n-[A-Za-z0-9_.-]{1,90}\Z")
STATUS = {"passed", "failed", "unsupported", "blocked", "executor_error", "missing", "indeterminate"}
NODE_TYPES = {"n8n-nodes-base.manualTrigger", "n8n-nodes-base.code",
              "n8n-nodes-base.executeCommand", "n8n-nodes-base.if",
              "n8n-nodes-base.stickyNote"}
RUN_ANCHOR = "const runId = 'n8n-' + String($execution.id) + '-' + Date.now();"
CONFIG = """return [{json:{
 mode:'fixture', liveAuthorized:false,
 profiles:[{id:'fixture-ok',provider:'fixture',model:'fixture-ok',thinking:false},
 {id:'fixture-mixed',provider:'fixture',model:'fixture-mixed',thinking:false}],
 probes:['generation','streaming','structured'],repetitions:3,
 max_logical_probes:18,max_output_tokens:128,timeout_seconds:30,
 baseline_run_id:null,minimum_success_rate:0.95,max_p95_increase_percent:30
}}];"""


def reject_nonfinite(_value):
    raise ValueError("nonfinite_artifact")


def read_json(path: Path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_FILE:
        raise ValueError("invalid_artifact")
    return json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_nonfinite)


def run_time(run_id: str) -> int:
    tail = run_id.rsplit("-", 1)[-1]
    return int(tail) if tail.isascii() and tail.isdigit() and len(tail) <= 16 else 0


def valid_report(value, run_id: str) -> bool:
    return (isinstance(value, dict) and value.get("schema_version") == 1
            and value.get("run_id") == run_id
            and value.get("mode") in ("fixture", "live")
            and value.get("fixture_only") == (value.get("mode") == "fixture")
            and isinstance(value.get("groups"), list)
            and 0 < len(value["groups"]) <= 120)


def atomic_json(path: Path, value) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=True, allow_nan=False), encoding="utf-8")
    temporary.replace(path)


def make_workflow(source: dict, run_id: str) -> dict:
    if not RUN_ID.fullmatch(run_id):
        raise ValueError("invalid_run_id")
    # Only the trusted, versioned manual benchmark is accepted; no webhook or arbitrary workflow input.
    if source.get("name") != "Psyche | Provider Reliability Benchmark v2" or source.get("active"):
        raise ValueError("unsupported_workflow_version")
    workflow = json.loads(json.dumps(source))
    nodes = workflow["nodes"]
    if any(n["type"] not in NODE_TYPES or n.get("credentials") for n in nodes):
        raise ValueError("unsupported_workflow_nodes")
    by_name = {n["name"]: n for n in nodes}
    if len(by_name) != len(nodes) or sum(n["type"].endswith(".manualTrigger") for n in nodes) != 1:
        raise ValueError("invalid_workflow_shape")
    for name in ("Experiment Configuration", "Validate Budget & Plan", "Classify Benchmark"):
        if by_name[name]["type"] != "n8n-nodes-base.code":
            raise ValueError("invalid_workflow_shape")
    by_name["Experiment Configuration"]["parameters"]["jsCode"] = CONFIG
    code = by_name["Validate Budget & Plan"]["parameters"]["jsCode"]
    if code.count(RUN_ANCHOR) != 1:
        raise ValueError("unsupported_run_id_contract")
    by_name["Validate Budget & Plan"]["parameters"]["jsCode"] = code.replace(
        RUN_ANCHOR, "const runId = " + json.dumps(run_id) + ";")
    workflow.update(id=WORKFLOW_ID, active=False, pinData={})
    return workflow


def extract_envelope(stdout: str, run_id: str) -> dict:
    """n8n CLI rawOutput emits execution JSON, possibly preceded by startup lines."""
    decoder = json.JSONDecoder()
    # Only root JSON objects at line starts; do not search arbitrary nested strings.
    for match in re.finditer(r"(?m)^\{", stdout):
        try:
            execution, _ = decoder.raw_decode(stdout, match.start())
            data = execution["data"]["resultData"]
            if data.get("error"):
                continue
            row = data["runData"]["Classify Benchmark"][-1]["data"]["main"][0][0]["json"]
            if valid_report(row, run_id) and row["fixture_only"] is True:
                transport = row["workflow_transport"]
                if (row["planned_probes"] == PLANNED and row["logical_calls_observed"] == 0
                        and transport["expected"] == PLANNED
                        and type(transport["observed"]) is int and 0 <= transport["observed"] <= PLANNED
                        and type(transport["errors"]) is int and transport["errors"] >= 0):
                    return row
        except (ValueError, KeyError, TypeError, IndexError):
            continue
    raise ValueError("n8n_final_report_missing")


def n8n_command() -> list[str]:
    node = shutil.which("node.exe") or shutil.which("node")
    launcher = shutil.which("n8n.cmd")
    if os.name != "nt" or not node or not launcher:
        raise ValueError("native_windows_node_and_n8n_required")
    # npm's Windows shim lives beside node_modules; invoke the JS entry directly, not a shell.
    entry = Path(launcher).resolve().parent / "node_modules" / "n8n" / "bin" / "n8n"
    if not entry.is_file():
        raise ValueError("global_n8n_entry_not_found")
    return [node, str(entry)]


def isolated_env(profile: Path, python: Path, connector: Path) -> dict[str, str]:
    allowed = {"PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "TEMP", "TMP",
               "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HOMEDRIVE", "HOMEPATH", "USERNAME",
               "PROGRAMFILES", "PROGRAMFILES(X86)", "SYSTEMDRIVE", "NUMBER_OF_PROCESSORS"}
    env = {k: v for k, v in os.environ.items() if k.upper() in allowed}
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        broker_port = sock.getsockname()[1]
    env.update(N8N_USER_FOLDER=str(profile), N8N_ENCRYPTION_KEY=secrets.token_hex(32),
               DB_TYPE="sqlite", EXECUTIONS_MODE="regular", N8N_LISTEN_ADDRESS="127.0.0.1",
               N8N_RUNNERS_ENABLED="true", N8N_RUNNERS_MODE="internal",
               N8N_RUNNERS_BROKER_LISTEN_ADDRESS="127.0.0.1", N8N_RUNNERS_BROKER_PORT=str(broker_port),
               N8N_BLOCK_ENV_ACCESS_IN_NODE="true", N8N_DIAGNOSTICS_ENABLED="false",
               N8N_VERSION_NOTIFICATIONS_ENABLED="false", N8N_TEMPLATES_ENABLED="false",
               N8N_COMMUNITY_PACKAGES_ENABLED="false", N8N_PERSONALIZATION_ENABLED="false",
               N8N_LOG_LEVEL="error", N8N_LOG_OUTPUT="console",
               NODES_EXCLUDE=json.dumps(["n8n-nodes-base.localFileTrigger", "n8n-nodes-base.merge"]),
               PSYCHE_N8N_PYTHON=str(python), PSYCHE_N8N_CONNECTOR=str(connector),
               PSYCHE_N8N_LIVE="0", PYTHONUTF8="1")
    return env


class Operator:
    def __init__(self, psyche: Path, dist: Path):
        self.psyche = psyche.resolve()
        self.dist = dist.resolve()
        self.python = self.psyche / ".venv" / "Scripts" / "python.exe"
        self.connector = self.psyche / "integrations/n8n/connectors/provider_benchmark.py"
        self.workflow = self.psyche / "integrations/n8n/workflows/provider_reliability.json"
        self.runs = self.psyche / "evals/results/n8n-provider"
        self.token = secrets.token_urlsafe(32)
        self.lock = threading.Lock()
        self.job = None

    def preflight(self) -> None:
        if not all(p.is_file() for p in (self.python, self.connector, self.workflow, self.dist / "index.html")):
            raise ValueError("missing_venv_workflow_connector_or_build")
        if not self.runs.resolve().is_relative_to(self.psyche):
            raise ValueError("invalid_report_root")
        n8n_command()
        make_workflow(read_json(self.workflow), "n8n-monitor-preflight-1")

    def directories(self) -> list[Path]:
        if not self.runs.resolve().is_relative_to(self.psyche) or not self.runs.is_dir():
            return []
        rows = [p for p in self.runs.iterdir() if RUN_ID.fullmatch(p.name)
                and p.is_dir() and not p.is_symlink() and p.resolve().parent == self.runs.resolve()]
        return sorted(rows, key=lambda p: (run_time(p.name), p.name), reverse=True)[:MAX_HISTORY]

    def report_paths(self) -> list[Path]:
        paths = []
        for directory in self.directories():
            for name in ("monitoring-report.json", "report.json"):
                candidate = directory / name
                if candidate.is_file() and not candidate.is_symlink() and candidate.resolve().parent == directory.resolve():
                    paths.append(candidate)
                    break
        return paths

    def history_version(self) -> str:
        items = []
        for p in self.report_paths():
            try:
                st = p.stat()
                items.append((p.parent.name, p.name, st.st_mtime_ns, st.st_size))
            except OSError:
                continue
        return hashlib.sha256(json.dumps(items).encode()).hexdigest()

    def reports(self) -> list[dict]:
        result, total = [], 0
        for p in self.report_paths():
            try:
                size = p.stat().st_size
                if total + size > MAX_HISTORY_BYTES:
                    break
                data = read_json(p)
                if valid_report(data, p.parent.name):
                    result.append(data)
                    total += size
            except (OSError, ValueError):
                continue
        return result

    def progress(self, run_id: str) -> dict:
        if not RUN_ID.fullmatch(run_id) or not self.runs.resolve().is_relative_to(self.psyche):
            return {"observed": 0, "statuses": {}, "probes": []}
        directory = self.runs / run_id / "probes"
        if directory.is_symlink() or directory.resolve() != self.runs.resolve() / run_id / "probes":
            return {"observed": 0, "statuses": {}, "probes": []}
        statuses: dict[str, int] = {}
        probes = []
        for index in range(PLANNED):
            try:
                row = read_json(directory / f"{index:04}.json")
                status = row.get("status")
                if row.get("run_id") != run_id or row.get("index") != index or status not in STATUS:
                    continue
                statuses[status] = statuses.get(status, 0) + 1
                probes.append({"index": index, "profile": row["profile_id"], "probe": row["probe"],
                               "repetition": row["repetition"], "status": status})
            except (OSError, ValueError, KeyError, AttributeError):
                continue
        return {"observed": len(probes), "statuses": statuses, "probes": probes}

    def status(self) -> dict:
        with self.lock:
            job = dict(self.job) if self.job else None
        if job:
            job.update(self.progress(job["run_id"]))
        return {"job": job, "history_version": self.history_version()}

    def start(self) -> dict | None:
        with self.lock:
            if self.job and self.job["state"] in {"queued", "importing", "running"}:
                return None
            run_id = f"n8n-monitor-{secrets.token_hex(8)}-{int(time.time() * 1000)}"
            self.job = {"run_id": run_id, "experiment": EXPERIMENT, "mode": "fixture",
                        "planned": PLANNED, "state": "queued", "error": None}
            snapshot = dict(self.job)
            threading.Thread(target=self.execute, args=(run_id,), daemon=False).start()
            return snapshot

    def transition(self, run_id: str, state: str, error: str | None = None) -> None:
        with self.lock:
            if self.job and self.job["run_id"] == run_id:
                self.job.update(state=state, error=error)

    def execute(self, run_id: str) -> None:
        stage = "preflight"
        try:
            self.preflight()
            command = n8n_command()
            workflow = make_workflow(read_json(self.workflow), run_id)
            with tempfile.TemporaryDirectory(prefix="psyche-n8n-console-") as temp:
                profile = Path(temp)
                export = profile / "workflow.json"
                atomic_json(export, workflow)
                env = isolated_env(profile, self.python, self.connector)
                stage = "importing"
                self.transition(run_id, stage)
                imported = subprocess.run(command + ["import:workflow", "--input=" + str(export)],
                                          cwd=profile, env=env, capture_output=True, timeout=180,
                                          check=False)
                if imported.returncode:
                    raise ValueError("n8n_import_failed")
                stage = "running"
                self.transition(run_id, stage)
                completed = subprocess.run(command + ["execute", "--id=" + WORKFLOW_ID, "--rawOutput"],
                                           cwd=profile, env=env, capture_output=True, timeout=240,
                                           check=False)
                if completed.returncode or len(completed.stdout) > 20_000_000:
                    raise ValueError("n8n_execute_failed")
                envelope = extract_envelope(completed.stdout.decode("utf-8", errors="replace"), run_id)
                directory = self.runs / run_id
                if directory.resolve().parent != self.runs.resolve() or directory.is_symlink():
                    raise ValueError("invalid_run_artifact_path")
                raw = read_json(directory / "report.json")
                if not valid_report(raw, run_id) or any(envelope.get(k) != raw.get(k) for k in (
                        "contract", "runner_sha256", "status_counts", "groups", "comparison",
                        "execution_status", "decision", "logical_calls_observed")):
                    raise ValueError("n8n_report_mismatch")
                atomic_json(directory / "monitoring-report.json", envelope)
            self.transition(run_id, "completed")
        except Exception as exc:
            # No n8n logs, environment variables, paths or arbitrary exception text cross HTTP.
            reason = str(exc) if isinstance(exc, ValueError) and re.fullmatch(r"[a-z0-9_]{1,90}", str(exc)) else type(exc).__name__
            self.transition(run_id, "failed", stage + ":" + reason)
            print("Fixture execution failed:", stage, reason, flush=True)


class Handler(BaseHTTPRequestHandler):
    server_version = "PsycheLocalConsole/1"

    @property
    def operator(self) -> Operator:
        return self.server.operator

    @property
    def origin(self) -> str:
        return f"http://127.0.0.1:{self.server.server_port}"

    def log_message(self, _format, *_args):
        return

    def reply(self, status: int, data, mime="application/json"):
        payload = json.dumps(data, ensure_ascii=True, allow_nan=False).encode() if mime == "application/json" else data
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(payload)

    def local_request(self, write=False) -> bool:
        origin = self.headers.get("Origin")
        return (self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"
                and self.headers.get("Sec-Fetch-Site") not in {"cross-site", "same-site"}
                and (origin == self.origin if write else origin in (None, self.origin)))

    def authorized(self) -> bool:
        return hmac.compare_digest(self.headers.get("X-Psyche-Token", ""), self.operator.token)

    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            return self.reply(403, {"error": "local_host_required"})
        path = urlsplit(self.path).path
        if path.startswith(BASE + "api/"):
            if not self.local_request():
                return self.reply(403, {"error": "local_origin_required"})
            route = path[len(BASE + "api/"):]
            if route == "session":
                return self.reply(200, {"token": self.operator.token, "experiment": EXPERIMENT})
            if not self.authorized():
                return self.reply(403, {"error": "session_required"})
            if route == "status":
                return self.reply(200, self.operator.status())
            if route == "reports":
                return self.reply(200, {"reports": self.operator.reports()})
            return self.reply(404, {"error": "unknown_endpoint"})
        if path == "/":
            self.send_response(303)
            self.send_header("Location", BASE)
            self.end_headers()
            return
        if not path.startswith(BASE):
            return self.reply(404, {"error": "not_found"})
        relative = path[len(BASE):] or "index.html"
        # Serve only the built app's index and Vite assets, never the source tree.
        if relative != "index.html" and not re.fullmatch(r"assets/[A-Za-z0-9_.-]+", relative):
            return self.reply(404, {"error": "not_found"})
        file = self.operator.dist / relative
        if file.is_symlink() or not file.is_file() or not file.resolve().is_relative_to(self.operator.dist):
            return self.reply(404, {"error": "not_found"})
        mime = {".js": "text/javascript", ".css": "text/css", ".html": "text/html"}.get(file.suffix)
        return self.reply(200, file.read_bytes(), mime or mimetypes.guess_type(file.name)[0] or "application/octet-stream")

    def do_POST(self):
        if not self.local_request(write=True) or not self.authorized():
            return self.reply(403, {"error": "local_session_required"})
        if self.path != BASE + "api/run":
            return self.reply(404, {"error": "unknown_endpoint"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            request = json.loads(self.rfile.read(size))
            if request != {"experiment": EXPERIMENT}:
                raise ValueError()
        except (ValueError, UnicodeError):
            return self.reply(400, {"error": "only_fixed_fixture_experiment_allowed"})
        job = self.operator.start()
        return self.reply(202 if job else 409, {"job": job} if job else {"error": "execution_already_running"})


def serve(operator: Operator, port: int = 8765):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.operator = operator
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    root = Path(__file__).resolve().parents[1]
    parser.add_argument("--psyche", type=Path, default=root.parent / "psyche")
    args = parser.parse_args()
    operator = Operator(args.psyche, root / "dist")
    operator.preflight()
    with serve(operator) as server:
        print("Psyche local operator: http://127.0.0.1:8765/psyche-monitoring/", flush=True)
        print("Fixture only. Existing n8n database and private conversations are not accessed.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
