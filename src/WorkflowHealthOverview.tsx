import type { Snapshot } from "./direct";
import { categories,categoryDescriptions,workflowLabel } from "./workflowCatalog";
import { healthRows } from "./workflowHealth";

export function WorkflowHealthOverview({snapshot, connected, onOpen}: {
  snapshot: Snapshot | null; connected: boolean; onOpen: (wid: string, eid?: string) => void;
}) {
  const rows = healthRows(snapshot, connected, Date.now());
  const healthy = rows?.filter(r => r.state === "healthy").length ?? 0;
  const groups=categories.map(category=>({category,rows:(rows??[]).filter(r=>workflowLabel(r.workflow).category===category)
    .sort((a,b)=>category==="Safety"?(workflowLabel(a.workflow).name==="Safety evaluation"?-1:workflowLabel(b.workflow).name==="Safety evaluation"?1:0):0)}))
    .filter(g=>g.rows.length);
  return <section className="panel" aria-label="Workflow health">
    <div className="trace-title"><div><h2>Workflow health</h2>
      <p className="muted small">Latest verified results for managed workflows, grouped as in Operations. Results older than 7 days are stale.</p>
    </div>{rows && <span className="source-pill">{healthy} / {rows.length} with recent evidence</span>}</div>
    {!rows ? <p className="muted">Health unavailable until the local monitor is connected and current.</p> :
      rows.length === 0 ? <p className="muted">No managed workflows observed.</p> :
      <div className="table-scroll"><table aria-label="Workflow health"><thead><tr><th>Workflow</th><th>Evidence</th><th>Last run</th></tr></thead>
        {groups.map(({category,rows:group})=><tbody key={category}>
          <tr className="control-group"><th colSpan={3}><strong>{category}</strong><span className="group-count">{group.length}</span><small className="muted">{categoryDescriptions[category]}</small></th></tr>
          {group.map(({workflow, state}) => <tr key={workflow.id}>
            <th><button className="text-button" onClick={() => onOpen(workflow.id, workflow.latest?.id)}>{workflowLabel(workflow).name}</button></th>
            <td><span className={"control-outcome " + (state === "healthy" ? "success" : state === "failed" ? "failed" : "no_data")}>{
              state === "healthy" ? "Recent evidence" : state === "attention" ? "Needs attention" : state[0].toUpperCase()+state.slice(1)
            }</span></td>
            <td>{workflow.latest?.stopped_ms ? new Date(workflow.latest.stopped_ms).toLocaleString() : "Unavailable"}</td>
          </tr>)}
        </tbody>)}</table></div>}
  </section>;
}
