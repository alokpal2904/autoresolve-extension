"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWebviewContent = getWebviewContent;
exports.loadIncidents = loadIncidents;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const db_1 = require("./db");
function getWebviewContent(incidents) {
    const statusBadge = (status) => {
        switch (status) {
            case "resolved":
                return "✅";
            case "in_progress":
                return "🔄";
            case "failed":
                return "❌";
            default:
                return "⏳";
        }
    };
    const statusText = (status) => {
        switch (status) {
            case "resolved":
                return "Resolved";
            case "in_progress":
                return "In Progress";
            case "failed":
                return "Failed";
            default:
                return "Pending";
        }
    };
    const incidentOptions = incidents
        .map((inc) => `<option value="${inc.id}">[${inc.id}] ${severityBadge(inc.severity)} ${statusBadge(inc.status)} ${inc.title} — ${inc.service}</option>`)
        .join("\n");
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>AutoResolve AI</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-foreground);
    background: var(--vscode-editor-background);
    padding: 16px;
  }
  h1 {
    font-size: 16px;
    font-weight: 500;
    margin-bottom: 16px;
    color: var(--vscode-foreground);
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .section { margin-bottom: 16px; }
  label {
    display: block;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--vscode-descriptionForeground);
    margin-bottom: 6px;
  }
  select, textarea {
    width: 100%;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border);
    border-radius: 4px;
    padding: 6px 8px;
    font-family: inherit;
    font-size: 13px;
  }
  select { height: 32px; }
  .incident-meta {
    background: var(--vscode-textBlockQuote-background);
    border-left: 3px solid var(--vscode-textBlockQuote-border);
    padding: 8px 12px;
    border-radius: 0 4px 4px 0;
    font-size: 12px;
    line-height: 1.6;
    margin-top: 8px;
    display: none;
  }
  .incident-meta.visible { display: block; }
  .steps {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .step-btn {
    padding: 6px 14px;
    border: none;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    background: var(--vscode-button-secondaryBackground);
    color: var(--vscode-button-secondaryForeground);
    transition: opacity 0.15s;
  }
  .step-btn:hover { opacity: 0.85; }
  .step-btn.primary {
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
  }
  .step-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .step-btn.active {
    background: var(--vscode-statusBarItem-activeBackground, #007acc);
    color: white;
  }
  #run-all-btn {
    width: 100%;
    padding: 8px;
    font-size: 13px;
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-weight: 500;
    margin-bottom: 12px;
  }
  #run-all-btn:hover { opacity: 0.85; }
  #run-all-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .output-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
  }
  #output {
    background: var(--vscode-terminal-background, #1e1e1e);
    color: var(--vscode-terminal-foreground, #d4d4d4);
    font-family: var(--vscode-editor-font-family, monospace);
    font-size: 12px;
    padding: 12px;
    border-radius: 4px;
    min-height: 300px;
    max-height: 500px;
    overflow-y: auto;
    white-space: pre-wrap;
    word-break: break-word;
    line-height: 1.5;
  }
  .clear-btn {
    font-size: 11px;
    background: none;
    border: none;
    color: var(--vscode-descriptionForeground);
    cursor: pointer;
    padding: 2px 6px;
  }
  .clear-btn:hover { color: var(--vscode-foreground); }
  .status-bar {
    display: flex;
    gap: 8px;
    margin-top: 10px;
    font-size: 11px;
    color: var(--vscode-descriptionForeground);
    align-items: center;
  }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #888; }
  .dot.running { background: #f0a500; animation: pulse 1s infinite; }
  .dot.done { background: #89d185; }
  .dot.error { background: #f48771; }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
  .tool-line { color: #569cd6; }
  .error-line { color: #f48771; }
  .success-line { color: #89d185; }
  .separator { border: none; border-top: 1px solid var(--vscode-widget-border); margin: 16px 0; }
</style>
</head>
<body>
<h1>⚡ AutoResolve AI</h1>

<div class="section">
  <label>Incident</label>
  <select id="incident-select" onchange="onIncidentChange()">
    <option value="">— select an incident —</option>
    ${incidentOptions}
  </select>
  <div class="incident-meta" id="incident-meta"></div>
</div>

<hr class="separator"/>

<div class="section">
  <label>Steps</label>
  <div class="steps">
    <button class="step-btn" id="btn-parse" onclick="runStep('parse')" disabled>📋 Parse</button>
    <button class="step-btn" id="btn-rca" onclick="runStep('rca')" disabled>🔍 Root Cause</button>
    <button class="step-btn" id="btn-fix" onclick="runStep('fix')" disabled>🔧 Fix</button>
    <button class="step-btn" id="btn-validate" onclick="runStep('validate')" disabled>✅ Validate</button>
    <button class="step-btn" id="btn-pr" onclick="runStep('pr')" disabled>🔀 Open PR</button>
  </div>
  <button id="run-all-btn" onclick="runFull()" disabled>▶ Run Full Resolution</button>
</div>

<div class="output-header">
  <label style="margin:0">Output</label>
  <button class="clear-btn" onclick="clearOutput()">clear</button>
</div>
<div id="output">Select an incident to begin...</div>

<div class="status-bar">
  <div class="dot" id="status-dot"></div>
  <span id="status-text">Idle</span>
</div>

<script>
  const vscode = acquireVsCodeApi();
  let currentIncident = null;
  let isRunning = false;

  const incidents = ${JSON.stringify(incidents)};

  function onIncidentChange() {
    const id = document.getElementById('incident-select').value;
    if (!id) { return; }

    currentIncident = incidents.find(i => i.id === id);
    if (!currentIncident) { return; }

    const statusBadges = { 'resolved': '✅', 'in_progress': '🔄', 'failed': '❌', 'pending': '⏳' };
    const statusNames = { 'resolved': 'Resolved', 'in_progress': 'In Progress', 'failed': 'Failed', 'pending': 'Pending' };
    const statusBadge = statusBadges[currentIncident.status] || '⏳';
    const statusName = statusNames[currentIncident.status] || 'Pending';

    const meta = document.getElementById('incident-meta');
    meta.innerHTML =
      '<strong>' + currentIncident.id + '</strong> · ' + currentIncident.severity +
      ' · ' + statusBadge + ' <strong>' + statusName + '</strong>' +
      '<br/>' + currentIncident.title +
      '<br/><span style="color:var(--vscode-descriptionForeground)">' + currentIncident.description + '</span>' +
      (currentIncident.resolution ? '<br/><span style="color:var(--vscode-descriptionForeground); margin-top:6px; display:block"><strong>Resolution:</strong> ' + currentIncident.resolution + '</span>' : '');
    meta.classList.add('visible');

    enableButtons(true);
    setOutput('Ready. Click a step button or "Run Full Resolution".');
  }

  function enableButtons(on) {
    ['btn-parse','btn-rca','btn-fix','btn-validate','btn-pr','run-all-btn'].forEach(id => {
      document.getElementById(id).disabled = !on || isRunning;
    });
  }

  function setStatus(state, text) {
    const dot = document.getElementById('status-dot');
    dot.className = 'dot ' + state;
    document.getElementById('status-text').textContent = text;
  }

  function setOutput(text) {
    document.getElementById('output').textContent = text;
  }

  function appendOutput(text) {
    const el = document.getElementById('output');
    el.textContent += text;
    el.scrollTop = el.scrollHeight;
  }

  function clearOutput() {
    document.getElementById('output').textContent = '';
  }

  function runStep(step) {
    if (!currentIncident || isRunning) { return; }
    sendToAgent(step, currentIncident);
  }

  function runFull() {
    if (!currentIncident || isRunning) { return; }
    sendToAgent('full', currentIncident);
  }

  function sendToAgent(mode, incident) {
    isRunning = true;
    enableButtons(false);
    setStatus('running', 'Agent running...');
    clearOutput();
    appendOutput('Starting ' + mode + ' for ' + incident.id + '...\\n\\n');

    vscode.postMessage({ type: 'run', mode, incidentId: incident.id });
  }

  window.addEventListener('message', event => {
    const msg = event.data;
    switch (msg.type) {
      case 'token':
        appendOutput(msg.text);
        break;
      case 'tool_call':
        appendOutput('\\n→ [tool] ' + msg.toolName + '\\n');
        break;
      case 'tool_result':
        // only show short result to avoid flooding UI
        const preview = msg.result.length > 200 ? msg.result.slice(0, 200) + '...' : msg.result;
        appendOutput('[result] ' + preview + '\\n\\n');
        break;
      case 'done':
        isRunning = false;
        enableButtons(true);
        setStatus('done', 'Done — ' + new Date().toLocaleTimeString());
        break;
      case 'error':
        isRunning = false;
        enableButtons(true);
        appendOutput('\\n\\nERROR: ' + msg.error);
        setStatus('error', 'Error');
        break;
    }
  });
</script>
</body>
</html>`;
}
async function loadIncidents(workspacePath) {
    const config = vscode.workspace.getConfiguration("autoresolve");
    const incidentsFolder = config.get("incidentsPath") || "incidents";
    const incidentsDir = path.join(workspacePath, incidentsFolder);
    if (!fs.existsSync(incidentsDir)) {
        console.log("Incidents folder not found at:", incidentsDir);
        return [];
    }
    const incidents = fs
        .readdirSync(incidentsDir)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((file) => {
        try {
            const raw = fs.readFileSync(path.join(incidentsDir, file), "utf-8");
            const parsed = JSON.parse(raw);
            return {
                id: parsed.id,
                title: parsed.title,
                severity: parsed.severity,
                service: parsed.service,
                description: parsed.description?.slice(0, 120) + "...",
                raw,
                status: "pending",
                resolution: ""
            };
        }
        catch (err) {
            console.error("Failed to parse incident file:", file, err);
            return null;
        }
    })
        .filter(Boolean);
    console.log("Loaded incident files:", incidents.length);
    // Fetch status from database for each incident
    for (const incident of incidents) {
        try {
            const record = await (0, db_1.getIncidentRecord)(incident.id);
            if (record) {
                incident.status = record.status;
                incident.resolution = record.resolution_description || "";
                console.log(`Loaded status for ${incident.id}: ${record.status}`);
            }
        }
        catch (err) {
            console.error(`Failed to load status for ${incident.id}:`, err);
        }
    }
    console.log("Final incidents with status:", incidents.map(i => ({ id: i.id, status: i.status })));
    return incidents;
}
function severityBadge(sev) {
    if (sev.includes("P0")) {
        return "🔴";
    }
    if (sev.includes("P1")) {
        return "🟠";
    }
    if (sev.includes("P2")) {
        return "🟡";
    }
    return "🟢";
}
//# sourceMappingURL=panel.js.map