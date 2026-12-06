import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import Request, urlopen
from urllib.error import HTTPError

from bridge.local_console import (BASE, EXPERIMENT, RUN_ANCHOR, Operator, extract_envelope,
                                  isolated_env, make_workflow, serve)


class ConsoleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.op = Operator(self.root / "psyche", self.root / "dist")
        self.op.dist.mkdir(parents=True)
        (self.op.dist / "index.html").write_text("<html>Dashboard</html>", encoding="utf-8")
        self.server = serve(self.op, 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.origin = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.tmp.cleanup()

    def request(self, route, payload=None, token=None, origin=None):
        headers = {}
        if token is not None:
            headers["X-Psyche-Token"] = token
        if origin is not None:
            headers["Origin"] = origin
        data = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(payload).encode()
        try:
            with urlopen(Request(self.origin + BASE + route, data=data, headers=headers), timeout=5) as response:
                return response.status, json.loads(response.read())
        except HTTPError as exc:
            return exc.code, json.loads(exc.read())

    def test_auth_and_fixed_experiment(self):
        self.assertEqual(self.request("api/status")[0], 403)
        # A top-level navigation from Pages is allowed; cross-site API access is not.
        with urlopen(Request(self.origin + BASE, headers={"Sec-Fetch-Site":"cross-site"}), timeout=5) as response:
            self.assertEqual(response.status, 200)
        with self.assertRaises(HTTPError) as rejected:
            urlopen(Request(self.origin + BASE + "api/session", headers={"Sec-Fetch-Site":"cross-site"}), timeout=5)
        self.assertEqual(rejected.exception.code, 403)
        self.assertEqual(self.request("api/session", origin="https://attacker.example")[0], 403)
        status, session = self.request("api/session")
        self.assertEqual(status, 200)
        token = session["token"]
        self.assertEqual(self.request("api/status", token=token)[0], 200)
        self.assertEqual(self.request("api/run", {"experiment": EXPERIMENT}, token)[0], 403)
        self.assertEqual(self.request("api/run", {"experiment": "arbitrary"}, token, self.origin)[0], 400)
        self.assertEqual(self.request("api/run", {"experiment": EXPERIMENT, "mode": "live"}, token, self.origin)[0], 400)
        with patch.object(self.op, "execute"):
            self.assertEqual(self.request("api/run", {"experiment": EXPERIMENT}, token, self.origin)[0], 202)
            self.assertEqual(self.request("api/run", {"experiment": EXPERIMENT}, token, self.origin)[0], 409)

    def test_history_and_probe_progress(self):
        run = "n8n-monitor-example-123"
        directory = self.op.runs / run
        (directory / "probes").mkdir(parents=True)
        report = {"schema_version": 1, "run_id": run, "mode": "fixture", "fixture_only": True, "groups": [{}]}
        (directory / "report.json").write_text(json.dumps(report), encoding="utf-8")
        (directory / "probes/0000.json").write_text(json.dumps({"run_id":run,"index":0,"profile_id":"fixture-ok","probe":"generation","repetition":1,"status":"passed"}), encoding="utf-8")
        self.assertEqual(self.op.reports(), [report])
        self.assertEqual(self.op.progress(run)["observed"], 1)
        self.assertEqual(self.op.progress(run)["statuses"], {"passed": 1})
        previous = self.op.history_version()
        (directory / "monitoring-report.json").write_text(json.dumps({**report, "workflow_transport": {"observed":18}}), encoding="utf-8")
        self.assertNotEqual(previous, self.op.history_version())
        self.assertIn("workflow_transport", self.op.reports()[0])
        self.assertEqual(self.op.progress("../private")["observed"], 0)

    def test_workflow_copy_is_fixture_only_and_isolated(self):
        names = ["Manual Benchmark", "Experiment Configuration", "Validate Budget & Plan", "Classify Benchmark"]
        source = {"name":"Psyche | Provider Reliability Benchmark v2","active":False,
                  "nodes":[{"name":n,"type":"n8n-nodes-base.manualTrigger" if n==names[0] else "n8n-nodes-base.code","parameters":{"jsCode":RUN_ANCHOR}} for n in names]}
        copied = make_workflow(source, "n8n-monitor-example-123")
        self.assertIn("liveAuthorized:false", copied["nodes"][1]["parameters"]["jsCode"])
        self.assertNotIn("Date.now", copied["nodes"][2]["parameters"]["jsCode"])
        self.assertEqual(source["nodes"][1]["parameters"]["jsCode"], RUN_ANCHOR)
        with patch.dict(os.environ, {"PSYCHE_N8N_LIVE":"1","OPENAI_API_KEY":"private","N8N_USER_FOLDER":"private"}):
            env = isolated_env(self.root, self.op.python, self.op.connector)
        self.assertEqual(env["PSYCHE_N8N_LIVE"], "0")
        self.assertNotIn("OPENAI_API_KEY", env)
        self.assertEqual(env["N8N_USER_FOLDER"], str(self.root))
        source["nodes"].append({"name":"bad","type":"n8n-nodes-base.webhook"})
        with self.assertRaises(ValueError):
            make_workflow(source, "n8n-monitor-example-123")

    def test_only_exact_n8n_classification_accepted(self):
        run = "n8n-monitor-example-123"
        report = {"schema_version":1,"run_id":run,"mode":"fixture","fixture_only":True,"groups":[{}],
                  "planned_probes":18,"logical_calls_observed":0,"workflow_transport":{"expected":18,"observed":18,"errors":0}}
        result = {"data":{"resultData":{"runData":{"Classify Benchmark":[{"data":{"main":[[{"json":report}]]}}]}}}}
        self.assertEqual(extract_envelope("startup\n"+json.dumps(result, indent=2),run),report)
        with self.assertRaises(ValueError):
            extract_envelope(json.dumps(result),"n8n-other-123")
        with self.assertRaises(ValueError):
            extract_envelope(json.dumps(report),run)


if __name__ == "__main__":
    unittest.main()
