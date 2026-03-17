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
exports.runAgent = runAgent;
const tools_1 = require("./tools");
const systemPrompt_1 = require("./systemPrompt");
// Tools in OpenAI function-calling format
const TOOLS = [
    {
        type: "function",
        function: {
            name: "read_file",
            description: "Read the contents of a file in the workspace. Always call this before writing.",
            parameters: {
                type: "object",
                properties: {
                    file_path: {
                        type: "string",
                        description: "Path relative to workspace root e.g. python-service/app/routes/auth.py"
                    }
                },
                required: ["file_path"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "write_file",
            description: "Write corrected content to a file. Always read_file first.",
            parameters: {
                type: "object",
                properties: {
                    file_path: {
                        type: "string",
                        description: "Path relative to workspace root"
                    },
                    content: {
                        type: "string",
                        description: "Complete new file content"
                    }
                },
                required: ["file_path", "content"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "list_files",
            description: "List files in a directory of the workspace.",
            parameters: {
                type: "object",
                properties: {
                    dir_path: {
                        type: "string",
                        description: "Directory path relative to workspace root"
                    }
                },
                required: ["dir_path"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "run_command",
            description: "Run a shell command from the workspace root. Use to run tests or install deps. Timeout 60s.",
            parameters: {
                type: "object",
                properties: {
                    command: {
                        type: "string",
                        description: "Shell command to execute"
                    }
                },
                required: ["command"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "create_github_pr",
            description: "Commit the fix, push a branch, and open a GitHub pull request.",
            parameters: {
                type: "object",
                properties: {
                    title: {
                        type: "string",
                        description: "PR title describing the fix"
                    },
                    body: {
                        type: "string",
                        description: "PR body with root cause and fix summary"
                    },
                    branch_name: {
                        type: "string",
                        description: "Git branch name e.g. fix/login-auth-error"
                    }
                },
                required: ["title", "body", "branch_name"]
            }
        }
    }
];
const MODEL = "openai/gpt-4o-mini";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_ITERATIONS = 20;
async function runAgent(opts) {
    const { apiKey, workspacePath, incidentJson, onToken, onToolCall, onToolResult, onError } = opts;
    // Load Readme_Agent.md as repo context
    let repoInfo = "";
    try {
        const fs = await Promise.resolve().then(() => __importStar(require("fs")));
        const path = await Promise.resolve().then(() => __importStar(require("path")));
        const agentReadme = path.join(workspacePath, "Readme_Agent.md");
        if (fs.existsSync(agentReadme)) {
            repoInfo = fs.readFileSync(agentReadme, "utf-8");
        }
    }
    catch { }
    const systemPrompt = (0, systemPrompt_1.buildSystemPrompt)(workspacePath, repoInfo);
    // OpenAI format: system message separate, then conversation
    const messages = [
        { role: "system", content: systemPrompt },
        {
            role: "user",
            content: `Resolve this incident. Follow the full workflow: parse → locate → root cause → fix → validate → report.\n\nIncident JSON:\n${incidentJson}`
        }
    ];
    let iterations = 0;
    let finalReport = "";
    while (iterations < MAX_ITERATIONS) {
        iterations++;
        let response;
        try {
            response = await fetch(OPENROUTER_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`,
                    "HTTP-Referer": "https://github.com/autoresolve-ai",
                    "X-Title": "AutoResolve AI"
                },
                body: JSON.stringify({
                    model: MODEL,
                    max_tokens: 4096,
                    temperature: 0.2,
                    tools: TOOLS,
                    tool_choice: "auto",
                    messages
                })
            });
        }
        catch (err) {
            onError(`Network error: ${String(err)}`);
            break;
        }
        if (!response.ok) {
            const errBody = await response.text();
            onError(`OpenRouter API error ${response.status}: ${errBody}`);
            break;
        }
        const data = await response.json();
        if (!data.choices || data.choices.length === 0) {
            onError("OpenRouter returned no choices");
            break;
        }
        const choice = data.choices[0];
        const message = choice.message;
        // Stream text to UI
        if (message.content) {
            onToken(message.content);
            finalReport += message.content;
        }
        // Add assistant message to history
        messages.push({
            role: "assistant",
            content: message.content ?? null,
            tool_calls: message.tool_calls
        });
        // If no tool calls → agent is done
        if (!message.tool_calls || message.tool_calls.length === 0) {
            break;
        }
        // Execute each tool call
        for (const toolCall of message.tool_calls) {
            const toolName = toolCall.function.name;
            let toolArgs = {};
            try {
                toolArgs = JSON.parse(toolCall.function.arguments);
            }
            catch {
                toolArgs = {};
            }
            onToolCall(toolName, toolArgs);
            const result = await (0, tools_1.executeTool)(toolName, toolArgs, workspacePath, (msg) => onToken(`\n${msg}\n`));
            onToolResult(toolName, result);
            // Feed result back as tool message
            messages.push({
                role: "tool",
                content: result,
                tool_call_id: toolCall.id
            });
        }
        // Continue loop — model will respond to tool results
    }
    if (iterations >= MAX_ITERATIONS) {
        onError(`Agent hit max iterations (${MAX_ITERATIONS}). Stopping.`);
    }
    return finalReport;
}
//# sourceMappingURL=agent.js.map