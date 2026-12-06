"""Run the actual trusted Psyche workflow in an isolated native Windows n8n CLI."""
import json
from pathlib import Path
import sys
import time
from bridge.local_console import Operator

psyche = Path(sys.argv[1]).resolve()
operator = Operator(psyche, Path("dist"))
operator.preflight()
job = operator.start()
assert job
deadline = time.monotonic() + 480
while time.monotonic() < deadline:
    status = operator.status()["job"]
    if status["state"] in {"completed", "failed"}:
        break
    time.sleep(2)
else:
    raise AssertionError("Native n8n fixture timed out")
assert status["state"] == "completed", status
assert status["observed"] == 18, status
assert status["statuses"] == {"passed":12,"failed":3,"unsupported":3}, status
report = next(r for r in operator.reports() if r["run_id"] == job["run_id"])
assert report["logical_calls_observed"] == 0
assert report["workflow_transport"] == {"expected":18,"observed":18,"errors":0,"statuses":{"passed":12,"failed":3,"unsupported":3}}
print("Native n8n CLI: 18/18 fixture outcomes, zero transport errors and zero provider calls.")
