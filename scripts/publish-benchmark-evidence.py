"""Publish only the synthetic n8n execution evidence produced by the dev gate."""
import json
import os
from pathlib import Path
import sys

root = Path(os.environ.get("BENCHMARK_OUTPUT_ROOT", Path(__file__).resolve().parents[1]))
evidence = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
if evidence["evidence_type"] != "isolated n8n synthetic execution" or any(
        r["status"] != "success" for r in evidence["runs"]):
    raise SystemExit("Synthetic n8n verification failed")
output = {"sha": os.environ.get("SOURCE_SHA", os.environ["GITHUB_SHA"]),
          "url": f'{os.environ["GITHUB_SERVER_URL"]}/{os.environ["GITHUB_REPOSITORY"]}/actions/runs/{os.environ["GITHUB_RUN_ID"]}',
          "runs": evidence["runs"]}
(root / "public/ai-model-benchmark/run.json").write_text(json.dumps(output), encoding="utf-8")
