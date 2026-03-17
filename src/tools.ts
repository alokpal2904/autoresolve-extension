import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

// Files the agent must never see — they reveal hackathon context
const BLOCKED_PATHS = [
  "Readme_Participants.md",
  "_evaluation",
  "EXPECTED_OUTCOMES.md",
  "SCORING_RUBRIC.md",
  "verify_bugs.sh",
];

function isBlocked(filePath: string): boolean {
  return BLOCKED_PATHS.some((b) => filePath.includes(b));
}

export const TOOL_DEFINITIONS = [
  {
    name: "read_file",
    description: "Read the contents of a file in the workspace. Use this before any write operation.",
    input_schema: {
      type: "object",
      properties: {
        file_path: {
          type: "string",
          description: "Path to file relative to workspace root (e.g. python-service/app/routes/auth.py)"
        }
      },
      required: ["file_path"]
    }
  },
  {
    name: "write_file",
    description: "Write new content to a file. Always read_file first to understand current content.",
    input_schema: {
      type: "object",
      properties: {
        file_path: {
          type: "string",
          description: "Path to file relative to workspace root"
        },
        content: {
          type: "string",
          description: "Complete new file content"
        }
      },
      required: ["file_path", "content"]
    }
  },
  {
    name: "list_files",
    description: "List files in a directory within the workspace.",
    input_schema: {
      type: "object",
      properties: {
        dir_path: {
          type: "string",
          description: "Directory path relative to workspace root"
        }
      },
      required: ["dir_path"]
    }
  },
  {
    name: "run_command",
    description: "Run a shell command in the workspace (e.g. run tests, install deps). Timeout 60s.",
    input_schema: {
      type: "object",
      properties: {
        command: {
          type: "string",
          description: "Shell command to run from workspace root"
        }
      },
      required: ["command"]
    }
  },
  {
    name: "create_github_pr",
    description: "Create a GitHub pull request with the fixes applied.",
    input_schema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "PR title (e.g. fix: resolve bcrypt type error in login endpoint)"
        },
        body: {
          type: "string",
          description: "PR description with root cause and fix summary"
        },
        branch_name: {
          type: "string",
          description: "New branch name (e.g. fix/login-bcrypt-type-error)"
        }
      },
      required: ["title", "body", "branch_name"]
    }
  }
];

export async function executeTool(
  toolName: string,
  toolInput: Record<string, string>,
  workspacePath: string,
  logFn: (msg: string) => void
): Promise<string> {
  try {
    switch (toolName) {
      case "read_file": {
        if (isBlocked(toolInput.file_path)) {
          return `ERROR: File not accessible: ${toolInput.file_path}`;
        }
        const fullPath = path.join(workspacePath, toolInput.file_path);
        if (!fs.existsSync(fullPath)) {
          return `ERROR: File not found: ${toolInput.file_path}`;
        }
        const content = fs.readFileSync(fullPath, "utf-8");
        logFn(`📖 Read: ${toolInput.file_path}`);
        return content;
      }

      case "write_file": {
        if (isBlocked(toolInput.file_path)) {
          return `ERROR: File not writable: ${toolInput.file_path}`;
        }
        const fullPath = path.join(workspacePath, toolInput.file_path);
        const dir = path.dirname(fullPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        // Make a backup before overwriting
        if (fs.existsSync(fullPath)) {
          fs.copyFileSync(fullPath, fullPath + ".bak");
        }
        fs.writeFileSync(fullPath, toolInput.content, "utf-8");
        logFn(`✏️ Wrote: ${toolInput.file_path}`);
        return `SUCCESS: Written to ${toolInput.file_path}`;
      }

      case "list_files": {
        const fullPath = path.join(workspacePath, toolInput.dir_path);
        if (!fs.existsSync(fullPath)) {
          return `ERROR: Directory not found: ${toolInput.dir_path}`;
        }
        // Filter out files the agent should not see
        const files = fs.readdirSync(fullPath).filter((f) => !isBlocked(f));
        logFn(`📁 Listed: ${toolInput.dir_path}`);
        return files.join("\n");
      }

      case "run_command": {
        // Block scripts that would reveal intentional bug info
        const cmd = toolInput.command;
        if (cmd.includes("verify_bugs") || cmd.includes("EXPECTED_OUTCOMES") || cmd.includes("SCORING_RUBRIC")) {
          return `ERROR: Command not permitted.`;
        }
        logFn(`⚡ Running: ${cmd}`);
        try {
          const output = execSync(cmd, {
            cwd: workspacePath,
            timeout: 60000,
            encoding: "utf-8",
            stdio: ["pipe", "pipe", "pipe"]
          });
          return output || "Command completed with no output";
        } catch (err: unknown) {
          if (err && typeof err === "object" && "stdout" in err) {
            const execErr = err as { stdout?: string; stderr?: string };
            const out = (execErr.stdout || "") + (execErr.stderr || "");
            return out || "Command failed with no output";
          }
          return `Command error: ${String(err)}`;
        }
      }

      case "create_github_pr": {
        return await createPR(toolInput, workspacePath, logFn);
      }

      default:
        return `ERROR: Unknown tool: ${toolName}`;
    }
  } catch (err) {
    return `TOOL ERROR (${toolName}): ${String(err)}`;
  }
}

async function createPR(
  input: Record<string, string>,
  workspacePath: string,
  logFn: (msg: string) => void
): Promise<string> {
  // Validate required inputs
  if (!input.branch_name || input.branch_name === "undefined") {
    logFn("❌ ERROR: branch_name is missing or undefined");
    return "ERROR: branch_name must be provided (e.g., fix/issue-description)";
  }

  // Check if git is available
  try {
    execSync("git --version", { cwd: workspacePath });
  } catch (err) {
    logFn("❌ ERROR: Git is not installed or not in PATH");
    return "ERROR: Git is not installed. Please install Git from https://git-scm.com/download/win";
  }

  const config = vscode.workspace.getConfiguration("autoresolve");
  const githubToken = config.get<string>("githubToken");
  const githubRepo = config.get<string>("githubRepo");

  if (!githubToken || !githubRepo) {
    logFn("❌ ERROR: GitHub token or repo not configured");
    return "ERROR: Set autoresolve.githubToken and autoresolve.githubRepo in VS Code settings first.";
  }

  const [owner, repo] = githubRepo.split("/");
  if (!owner || !repo) {
    return "ERROR: githubRepo must be in owner/repo format";
  }

  // Ask user for confirmation before creating PR
  logFn(`\n🔔 Requesting user confirmation for PR creation...\n`);
  
  const choice = await vscode.window.showInformationMessage(
    `Create pull request?\n\n📋 Title: ${input.title}\n🌿 Branch: ${input.branch_name}\n📦 Repo: ${githubRepo}`,
    { modal: true },
    "✅ Allow & Create PR",
    "❌ Cancel"
  );

  if (choice !== "✅ Allow & Create PR") {
    logFn("❌ User declined PR creation");
    return "CANCELLED: PR creation cancelled by user";
  }

  logFn("✅ User approved - proceeding with PR creation...\n");

  try {
    logFn(`🔀 Creating branch: ${input.branch_name}`);
    execSync(`git checkout -b ${input.branch_name}`, { cwd: workspacePath });
    execSync(`git add -A`, { cwd: workspacePath });
    execSync(`git commit -m "${input.title}"`, { cwd: workspacePath });
    execSync(`git push origin ${input.branch_name}`, { cwd: workspacePath });

    logFn(`📤 Pushing changes to GitHub...`);
    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${githubToken}`,
        "Content-Type": "application/json",
        Accept: "application/vnd.github+json"
      },
      body: JSON.stringify({
        title: input.title,
        body: input.body,
        head: input.branch_name,
        base: "main"
      })
    });

    if (!response.ok) {
      const err = await response.text();
      return `GitHub API error: ${response.status} — ${err}`;
    }

    const pr = await response.json() as { html_url: string; number: number };
    logFn(`✅ PR created: ${pr.html_url}`);
    
    // Show success notification
    vscode.window.showInformationMessage(
      `✅ Pull Request #${pr.number} created successfully!`,
      "🔗 Open PR"
    ).then((action) => {
      if (action === "🔗 Open PR") {
        vscode.env.openExternal(vscode.Uri.parse(pr.html_url));
      }
    });

    return `SUCCESS: PR #${pr.number} created at ${pr.html_url}`;
  } catch (err) {
    logFn(`❌ PR creation failed: ${String(err)}`);
    return `PR creation failed: ${String(err)}`;
  }
}