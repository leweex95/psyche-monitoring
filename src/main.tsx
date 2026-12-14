import React from "react";
import {createRoot} from "react-dom/client";
import {isLocalOperator} from "./local";
import {DirectConsole} from "./DirectConsole";
import "./style.css";

// Public Pages is an access notice, not an execution or fixture dashboard.
function PrivateOnly(){return <main className="private-only"><section className="panel"><div className="eyebrow top-kicker">PSYCHE LLMOPS</div><h1>Private monitoring console</h1><p className="muted">Operational telemetry and costs are only available from the local monitoring service. No fixture history, remote dispatch, imports or private data are loaded on this public page.</p><p className="muted small">Start the Psyche monitoring launcher and open the exact loopback origin on your own machine.</p><a className="secondary" href="http://127.0.0.1:8765/psyche-monitoring/">Open local console</a></section></main>}
createRoot(document.getElementById("root")!).render(<React.StrictMode>{isLocalOperator()?<DirectConsole/>:<PrivateOnly/>}</React.StrictMode>);
