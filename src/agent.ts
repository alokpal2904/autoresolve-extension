import { executeTool } from "./tools";
import { buildSystemPrompt } from "./systemPrompt";

export interface AgentOptions {
  apiKey: string;
  workspacePath: string;
  incidentJson: string;
  onToken: (text: string) => void;
  onToolCall: (toolName: string, input: Record<string, string>) => void;
  onToolResult: (toolName: string, result: string) => void;
  onError: (err: string) => void;
}

// OpenAI-compatible message types (OpenRouter uses same format)
type Message =
  | { role: "system";    content: string }
  | { role: "user";      content: string | ContentPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool";      content: string; tool_call_id: string };

type ContentPart = { type: "text"; text: string };

type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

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

const MODEL         = "openai/gpt-4o-mini";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_ITERATIONS = 20;

export async function runAgent(opts: AgentOptions): Promise<string> {
  const { apiKey, workspacePath, incidentJson, onToken, onToolCall, onToolResult, onError } = opts;

  // Load Readme_Agent.md as repo context
  let repoInfo = "";
  try {
    const fs   = await import("fs");
    const path = await import("path");
    const agentReadme = path.join(workspacePath, "Readme_Agent.md");
    if (fs.existsSync(agentReadme)) {
      repoInfo = fs.readFileSync(agentReadme, "utf-8");
    }
  } catch {}

  const systemPrompt = buildSystemPrompt(workspacePath, repoInfo);

  // OpenAI format: system message separate, then conversation
  const messages: Message[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Resolve this incident. Follow the full workflow: parse → locate → root cause → fix → validate → report.\n\nIncident JSON:\n${incidentJson}`
    }
  ];

  let iterations   = 0;
  let finalReport  = "";

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    let response: Response;
    try {
      response = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "HTTP-Referer":  "https://github.com/autoresolve-ai",
          "X-Title":       "AutoResolve AI"
        },
        body: JSON.stringify({
          model:       MODEL,
          max_tokens:  4096,
          temperature: 0.2,
          tools:       TOOLS,
          tool_choice: "auto",
          messages
        })
      });
    } catch (err) {
      onError(`Network error: ${String(err)}`);
      break;
    }

    if (!response.ok) {
      const errBody = await response.text();
      onError(`OpenRouter API error ${response.status}: ${errBody}`);
      break;
    }

    const data = await response.json() as {
      choices: Array<{
        message: {
          role: string;
          content: string | null;
          tool_calls?: ToolCall[];
        };
        finish_reason: string;
      }>;
    };

    if (!data.choices || data.choices.length === 0) {
      onError("OpenRouter returned no choices");
      break;
    }

    const choice  = data.choices[0];
    const message = choice.message;

    // Stream text to UI
    if (message.content) {
      onToken(message.content);
      finalReport += message.content;
    }

    // Add assistant message to history
    messages.push({
      role:       "assistant",
      content:    message.content ?? null,
      tool_calls: message.tool_calls
    });

    // If no tool calls → agent is done
    if (!message.tool_calls || message.tool_calls.length === 0) {
      break;
    }

    // Execute each tool call
    for (const toolCall of message.tool_calls) {
      const toolName = toolCall.function.name;

      let toolArgs: Record<string, string> = {};
      try {
        toolArgs = JSON.parse(toolCall.function.arguments);
      } catch {
        toolArgs = {};
      }

      onToolCall(toolName, toolArgs);

      const result = await executeTool(
        toolName,
        toolArgs,
        workspacePath,
        (msg) => onToken(`\n${msg}\n`)
      );

      onToolResult(toolName, result);

      // Feed result back as tool message
      messages.push({
        role:         "tool",
        content:      result,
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