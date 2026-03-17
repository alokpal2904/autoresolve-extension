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
exports.getGitHubConfig = getGitHubConfig;
exports.setupGitHub = setupGitHub;
exports.createPullRequest = createPullRequest;
const vscode = __importStar(require("vscode"));
const child_process_1 = require("child_process");
async function getGitHubConfig(context) {
    const config = vscode.workspace.getConfiguration("autoresolve");
    let token = config.get("githubToken");
    let repo = config.get("githubRepo");
    // If not in settings, try to get from secrets
    if (!token) {
        token = await context.secrets.get("github_token");
    }
    if (!token || !repo) {
        return null;
    }
    return { token, repo };
}
async function setupGitHub(context) {
    const existing = await getGitHubConfig(context);
    if (existing) {
        return existing;
    }
    // Prompt user for GitHub token
    const token = await vscode.window.showInputBox({
        prompt: "Enter your GitHub Personal Access Token",
        password: true,
        placeHolder: "ghp_...",
        ignoreFocusOut: true,
        validateInput: (value) => {
            if (!value)
                return "Token is required";
            if (!value.startsWith("ghp_"))
                return "Invalid GitHub token format";
            return null;
        }
    });
    if (!token) {
        vscode.window.showWarningMessage("GitHub authentication skipped. PR creation will not work.");
        return null;
    }
    // Prompt user for repo
    const repo = await vscode.window.showInputBox({
        prompt: "Enter your GitHub repository (owner/repo)",
        placeHolder: "alokpal2904/shopstack-platform",
        ignoreFocusOut: true,
        validateInput: (value) => {
            if (!value)
                return "Repository is required";
            if (!value.includes("/"))
                return "Format should be owner/repo";
            return null;
        }
    });
    if (!repo) {
        vscode.window.showWarningMessage("GitHub repository not set. PR creation will not work.");
        return null;
    }
    // Store in secure storage
    await context.secrets.store("github_token", token);
    // Store repo in settings (it's not sensitive)
    await vscode.workspace.getConfiguration("autoresolve").update("githubRepo", repo, vscode.ConfigurationTarget.WorkspaceFolder);
    vscode.window.showInformationMessage("GitHub authentication successful!");
    return { token, repo };
}
async function createPullRequest(workspacePath, title, body, branchName, githubConfig) {
    try {
        const [owner, repo] = githubConfig.repo.split("/");
        if (!owner || !repo) {
            return { success: false, message: "Invalid repository format" };
        }
        // Create and checkout branch
        try {
            (0, child_process_1.execSync)(`git checkout -b ${branchName}`, { cwd: workspacePath, stdio: "pipe" });
        }
        catch {
            // Branch might already exist, try checking out
            (0, child_process_1.execSync)(`git checkout ${branchName}`, { cwd: workspacePath, stdio: "pipe" });
        }
        // Stage and commit
        (0, child_process_1.execSync)(`git add -A`, { cwd: workspacePath, stdio: "pipe" });
        (0, child_process_1.execSync)(`git commit -m "${title}"`, { cwd: workspacePath, stdio: "pipe" });
        // Push to origin
        (0, child_process_1.execSync)(`git push -u origin ${branchName}`, { cwd: workspacePath, stdio: "pipe" });
        // Create PR via GitHub API
        const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${githubConfig.token}`,
                "Content-Type": "application/json",
                "Accept": "application/vnd.github.v3+json"
            },
            body: JSON.stringify({
                title: title,
                body: body,
                head: branchName,
                base: "main"
            })
        });
        if (!response.ok) {
            const error = await response.json();
            const message = error.message || `GitHub API Error: ${response.status}`;
            return { success: false, message };
        }
        const pr = await response.json();
        return {
            success: true,
            url: pr.html_url,
            message: `PR #${pr.number} created successfully`
        };
    }
    catch (err) {
        return { success: false, message: `Failed to create PR: ${String(err)}` };
    }
}
//# sourceMappingURL=github.js.map