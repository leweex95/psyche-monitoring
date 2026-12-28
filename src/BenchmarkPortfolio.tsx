const portfolio="https://github.com/leweex95/psyche/blob/main/portfolio/ai-model-benchmark/";
const preview="https://leweex95.github.io/psyche-monitoring/dev/#/ai-model-benchmark";

export function BenchmarkPortfolio({editorEndpoint}:{editorEndpoint:string}){
 return <section className="panel direct-settings" aria-labelledby="ai-model-benchmark-title">
  <div className="trace-title"><div><h2 id="ai-model-benchmark-title">AI Model Benchmark</h2><p className="muted small">Model selection · Portable n8n portfolio workflow</p></div><span className="source-pill fixture">Synthetic demo</span></div>
  <p>Compare model profiles on identical tasks with quality, reliability, latency and estimated cost gates.</p>
  <div className="direct-evidence">
   <strong>Live model selection: not qualified</strong>
   <p className="muted small">Live portfolio results and recommendations are unavailable until bounded execution and provider identity are verified. The demo evidence is separate from operational results and does not measure live inference.</p>
  </div>
  <div className="actions">
   <a className="primary" href={portfolio+"ai-model-benchmark.json"} target="_blank" rel="noreferrer">View workflow JSON ↗</a>
   <a className="secondary" href={preview} target="_blank" rel="noreferrer">View demo results &amp; recommendation ↗</a>
   <a className="secondary" href={portfolio+"evidence.json"} target="_blank" rel="noreferrer">Recorded demo evidence ↗</a>
   <a className="secondary" href={portfolio+"README.md"} target="_blank" rel="noreferrer">Workflow instructions ↗</a>
   <a className="secondary" href={editorEndpoint} target="_blank" rel="noreferrer">Open n8n editor ↗</a>
  </div>
  <p className="muted small">To run the portable demonstration, download the JSON from GitHub and import it into a separate inactive n8n workflow. Operational Provider Reliability Benchmark and daily provider health checks remain separate.</p>
 </section>;
}
