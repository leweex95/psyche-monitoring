export function BenchmarkPortfolio({editorEndpoint}:{editorEndpoint:string}){
 return <section className="panel direct-settings"><h2>AI Model Benchmark</h2>
  <p>Compare the portfolio selection method using the portable n8n demonstration.</p>
  <p className="direct-notice">The published workflow uses synthetic responses and prices. Live ChatGPT and Gemini qualification and production model selection remain unavailable until bounded execution and identity are verified.</p>
  <div className="actions">{window.location.pathname.startsWith("/psyche-monitoring/dev/")&&<a className="secondary" href="#/ai-model-benchmark">Open development benchmark preview</a>}<a className="secondary" href="https://github.com/leweex95/psyche/blob/main/portfolio/ai-model-benchmark/ai-model-benchmark.json" target="_blank" rel="noreferrer">View workflow JSON ↗</a>
   <a className="secondary" href="https://github.com/leweex95/psyche/blob/main/portfolio/ai-model-benchmark/README.md" target="_blank" rel="noreferrer">Workflow instructions ↗</a>
   <a className="secondary" href={editorEndpoint} target="_blank" rel="noreferrer">Open n8n ↗</a></div>
  <h3>Using the demonstration</h3><p>Download the JSON from GitHub and import it into a separate inactive n8n workflow. Edit Experiment Configuration and run Manual Benchmark to inspect Portfolio Decision.</p>
  <p className="muted small">Provider reliability remains the existing operational benchmark. The daily provider health check is a separate capability.</p>
 </section>;
}
