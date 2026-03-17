import * as vscode from "vscode";
import { getWebviewContent, loadIncidents } from "./panel";
import { runAgent } from "./agent";

let panel: vscode.WebviewPanel | undefined;

export function activate(context: vscode.ExtensionContext) {
  console.log("AutoResolve AI activated");

  context.subscriptions.push(
    vscode.commands.registerCommand("autoresolve.open", () => {
      openPanel(context);
    })
  );

  // Set OpenRouter API key securely in VS Code SecretStorage
  context.subscriptions.push(
    vscode.commands.registerCommand("autoresolve.setApiKey", async () => {
      const key = await vscode.window.showInputBox({
        prompt: "Enter your OpenRouter API Key",
        password: true,
        placeHolder: "sk-or-..."
      });
      if (key) {
        await context.secrets.store("openrouter_api_key", key);
        vscode.window.showInformationMessage("AutoResolve: OpenRouter API key saved.");
      }
    })
  );
}

function openPanel(context: vscode.ExtensionContext) {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    vscode.window.showErrorMessage("AutoResolve: Open a workspace folder first (e.g. shopstack-platform).");
    return;
  }

  // This is the path to whatever folder you opened — shopstack-platform
  const workspacePath = workspaceFolders[0].uri.fsPath;

  if (panel) {
    panel.reveal(vscode.ViewColumn.Two);
    return;
  }

  panel = vscode.window.createWebviewPanel(
    "autoresolvePanel",
    "AutoResolve AI",
    vscode.ViewColumn.Two,
    { enableScripts: true, retainContextWhenHidden: true }
  );

  const incidents = loadIncidents(workspacePath);
  if (incidents.length === 0) {
    vscode.window.showWarningMessage(
      "AutoResolve: No incident JSON files found in the incidents/ folder."
    );
  }

  panel.webview.html = getWebviewContent(incidents);

  panel.webview.onDidReceiveMessage(
    async (message) => {
      if (message.type === "run") {
        await handleRun(message, workspacePath, context, incidents);
      }
    },
    undefined,
    context.subscriptions
  );

  panel.onDidDispose(() => { panel = undefined; });
}

async function handleRun(
  message: { type: string; mode: string; incidentId: string },
  workspacePath: string,
  context: vscode.ExtensionContext,
  incidents: ReturnType<typeof loadIncidents>
) {
  // Retrieve OpenRouter API key from secure storage
  const apiKey = await context.secrets.get("openrouter_api_key");
  if (!apiKey) {
    panel?.webview.postMessage({
      type: "error",
      error: "No API key set. Run: Cmd+Shift+P → AutoResolve: Set OpenRouter API Key"
    });
    return;
  }

  const incident = incidents.find((i) => i.id === message.incidentId);
  if (!incident) {
    panel?.webview.postMessage({ type: "error", error: `Incident ${message.incidentId} not found` });
    return;
  }

  const modeInstructions: Record<string, string> = {
    parse:    "ONLY perform Step 1 (Parse). Summarize the incident. Do not read code or apply any fix.",
    rca:      "Perform Steps 1–3 (Parse, Locate, Root Cause). Read the relevant file and diagnose. Do not fix yet.",
    fix:      "Perform Steps 1–4 (Parse, Locate, Root Cause, Fix). Apply the fix with write_file. Do not run tests.",
    validate: "Perform Steps 1–5 (full workflow except PR). Fix the code and validate with tests.",
    pr:       "Perform the full workflow including creating a GitHub PR.",
    full:     "Perform the FULL workflow: parse → locate → root cause → fix → validate → report."
  };

  const modeHint = modeInstructions[message.mode] || modeInstructions.full;
  const augmentedPrompt = `${incident.raw}\n\n---\nInstruction: ${modeHint}`;

  try {
    await runAgent({
      apiKey,
      workspacePath,
      incidentJson: augmentedPrompt,
      onToken:      (text)            => panel?.webview.postMessage({ type: "token", text }),
      onToolCall:   (toolName, input) => panel?.webview.postMessage({ type: "tool_call", toolName, input }),
      onToolResult: (toolName, result)=> panel?.webview.postMessage({ type: "tool_result", toolName, result }),
      onError:      (err)             => panel?.webview.postMessage({ type: "error", error: err })
    });

    panel?.webview.postMessage({ type: "done" });
  } catch (err) {
    panel?.webview.postMessage({ type: "error", error: String(err) });
  }
}

export function deactivate() {}