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
exports.TOOL_DEFINITIONS = void 0;
exports.executeTool = executeTool;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const child_process_1 = require("child_process");
// Files the agent must never see — they reveal hackathon context
const BLOCKED_PATHS = [
    "Readme_Participants.md",
    "_evaluation",
    "EXPECTED_OUTCOMES.md",
    "SCORING_RUBRIC.md",
    "verify_bugs.sh",
];
function isBlocked(filePath) {
    return BLOCKED_PATHS.some((b) => filePath.includes(b));
}
exports.TOOL_DEFINITIONS = [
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
async function executeTool(toolName, toolInput, workspacePath, logFn) {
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
                    const output = (0, child_process_1.execSync)(cmd, {
                        cwd: workspacePath,
                        timeout: 60000,
                        encoding: "utf-8",
                        stdio: ["pipe", "pipe", "pipe"]
                    });
                    return output || "Command completed with no output";
                }
                catch (err) {
                    if (err && typeof err === "object" && "stdout" in err) {
                        const execErr = err;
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
    }
    catch (err) {
        return `TOOL ERROR (${toolName}): ${String(err)}`;
    }
}
async function createPR(input, workspacePath, logFn) {
    const config = vscode.workspace.getConfiguration("autoresolve");
    const githubToken = config.get("githubToken");
    const githubRepo = config.get("githubRepo");
    if (!githubToken || !githubRepo) {
        return "ERROR: Set autoresolve.githubToken and autoresolve.githubRepo in VS Code settings first.";
    }
    const [owner, repo] = githubRepo.split("/");
    if (!owner || !repo) {
        return "ERROR: githubRepo must be in owner/repo format";
    }
    // Ask user for confirmation before creating PR
    logFn(`\n🔔 Requesting user confirmation for PR creation...\n`);
    const choice = await vscode.window.showInformationMessage(`Create pull request?\n\n📋 Title: ${input.title}\n🌿 Branch: ${input.branch_name}\n📦 Repo: ${githubRepo}`, { modal: true }, "✅ Allow & Create PR", "❌ Cancel");
    if (choice !== "✅ Allow & Create PR") {
        logFn("❌ User declined PR creation");
        return "CANCELLED: PR creation cancelled by user";
    }
    logFn("✅ User approved - proceeding with PR creation...\n");
    try {
        logFn(`🔀 Creating branch: ${input.branch_name}`);
        (0, child_process_1.execSync)(`git checkout -b ${input.branch_name}`, { cwd: workspacePath });
        (0, child_process_1.execSync)(`git add -A`, { cwd: workspacePath });
        (0, child_process_1.execSync)(`git commit -m "${input.title}"`, { cwd: workspacePath });
        (0, child_process_1.execSync)(`git push origin ${input.branch_name}`, { cwd: workspacePath });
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
        const pr = await response.json();
        logFn(`✅ PR created: ${pr.html_url}`);
        // Show success notification
        vscode.window.showInformationMessage(`✅ Pull Request #${pr.number} created successfully!`, "🔗 Open PR").then((action) => {
            if (action === "🔗 Open PR") {
                vscode.env.openExternal(vscode.Uri.parse(pr.html_url));
            }
        });
        return `SUCCESS: PR #${pr.number} created at ${pr.html_url}`;
    }
    catch (err) {
        logFn(`❌ PR creation failed: ${String(err)}`);
        return `PR creation failed: ${String(err)}`;
    }
}
//# sourceMappingURL=tools.js.map