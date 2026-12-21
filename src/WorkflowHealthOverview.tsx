import type { Snapshot } from "./direct";
import { workflowLabel } from "./workflowCatalog";
import { healthRows } from "./workflowHealth";

export function WorkflowHealthOverview({snapshot, connected, onOpen}: {
  snapshot: Snapshot | null; connected: boolean; onOpen: (wid: string, eid?: string) => void;
}) {
  const rows = healthRows(snapshot, connected, Date.now());
  const healthy = rows?.filter(r => r.state === "healthy").length ?? 0;
  return <section className="panel" aria-label="Workflow health">
    <div className="trace-title"><div><h2>Workflow health</h2>
      <p className="muted small">Latest retained evidence for the current workflow definition, within 7 days. No model calls are made here.</p>
    </div>{rows && <span className="source-pill">{healthy} / {rows.length} with recent evidence</span>}</div>
    {!rows ? <p className="muted">Health unavailable until the local monitor is connected and current.</p> :
      rows.length === 0 ? <p className="muted">No managed workflows observed.</p> :
      <div className="table-scroll"><table><thead><tr><th>Workflow</th><th>Evidence</th><th>Last run</th></tr></thead>
        <tbody>{rows.map(({workflow, state}) => <tr key={workflow.id}>
          <th><button className="text-button" onClick={() => onOpen(workflow.id, workflow.latest?.id)}>{workflowLabel(workflow).name}</button></th>
          <td><span className={"control-outcome " + (state === "healthy" ? "success" : state === "failed" ? "failed" : "no_data")}>{
            state === "healthy" ? "Recent evidence" : state === "attention" ? "Needs attention" : state[0].toUpperCase()+state.slice(1)
          }</span></td>
          <td>{workflow.latest?.stopped_ms ? new Date(workflow.latest.stopped_ms).toLocaleString() : "Unavailable"}</td>
        </tr>)}</tbody></table></div>}
  </section>;
}
