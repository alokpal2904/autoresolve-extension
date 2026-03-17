# GitHub Configuration & PR Creation Guide

## How to Configure GitHub Token

### Step 1: Create a GitHub Personal Access Token (PAT)

1. Go to **GitHub Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**
   - URL: https://github.com/settings/tokens

2. Click **"Generate new token (classic)"**

3. **Configure the token:**
   - **Token name:** `AutoResolve AI`
   - **Expiration:** Choose 90 days or custom
   - **Scopes:** Select these permissions:
     ```
     ☑️ repo (Full control of private repositories)
     ☑️ workflow (Update GitHub Actions workflows)
     ```

4. Click **"Generate token"** and **copy the token immediately** (you won't see it again!)

### Step 2: Configure in VS Code

1. In AutoResolve panel, go to:
   - **Cmd+Shift+P** → Search **"AutoResolve: Set OpenRouter API Key"**
   - Or open **VS Code Settings** (Ctrl+,)

2. Search for **"autoresolve"** in settings

3. Configure these two settings:

   **a) autoresolve.githubToken**
   - Paste your GitHub Personal Access Token here
   - Example: `ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxx`

   **b) autoresolve.githubRepo**
   - Enter your repository in `owner/repo` format
   - Example: `alokpal2904/shopstack-platform`

### Step 3: Update package.json (if needed)

The settings are already defined in `package.json`:

```json
"configuration": {
  "title": "AutoResolve AI",
  "properties": {
    "autoresolve.githubToken": {
      "type": "string",
      "default": "",
      "description": "GitHub Personal Access Token (for creating PRs)"
    },
    "autoresolve.githubRepo": {
      "type": "string",
      "default": "",
      "description": "GitHub repo in owner/repo format e.g. alokpal2904/shopstack-platform"
    }
  }
}
```

---

## PR Creation Workflow

### When Agent Runs "Full Resolution" (PR mode):

1. **Agent fixes the code** and prepares PR details
2. **Agent requests PR creation** with the `create_github_pr` tool
3. **Confirmation Dialog appears:**
   ```
   Create pull request?
   
   📋 Title: fix: resolve bcrypt type error in login endpoint
   🌿 Branch: fix/login-bcrypt-type-error
   📦 Repo: alokpal2904/shopstack-platform
   
   [✅ Allow & Create PR] [❌ Cancel]
   ```

4. **User clicks "✅ Allow & Create PR"** to proceed
5. **Automatic process starts:**
   - ✅ Creates new branch
   - ✅ Commits changes with PR title
   - ✅ Pushes branch to GitHub
   - ✅ Creates pull request via GitHub API

6. **Success notification** with link to PR:
   ```
   ✅ Pull Request #42 created successfully!
   [🔗 Open PR] button to view it
   ```

---

## What Each Setting Does

| Setting | Purpose | Example |
|---------|---------|---------|
| `autoresolve.githubToken` | Authenticates with GitHub API | `ghp_xxxxxx...` |
| `autoresolve.githubRepo` | Target repository | `alokpal2904/shopstack-platform` |
| `autoresolve.incidentsPath` | Folder with incident JSON files | `incidents` |

---

## Troubleshooting

### ❌ "Set autoresolve.githubToken and autoresolve.githubRepo in VS Code settings first"
- Go to VS Code Settings (Ctrl+,)
- Search for "autoresolve.githubToken"
- Paste your GitHub PAT token
- Search for "autoresolve.githubRepo"
- Enter in format: `owner/repo`

### ❌ "GitHub API error: 401"
- Your token is invalid or expired
- Generate a new token and update settings

### ❌ "GitHub API error: 422"
- Branch already exists
- Repository doesn't have `main` branch (check your default branch)
- Try with different branch name

### ❌ "git push origin ... Permission denied"
- GitHub token doesn't have repo write permissions
- Regenerate token with `repo` scope selected

---

## Git Requirements

Ensure your local repository is properly configured:

```bash
git config --global user.name "Your Name"
git config --global user.email "your.email@example.com"
```

And you're on the correct branch before running PR creation:

```bash
git status
git branch
```

---

## Security Best Practices

✅ **DO:**
- Use personal access tokens (not your password)
- Set token expiration (90 days recommended)
- Limit scopes to minimum required (`repo` + `workflow`)
- Rotate tokens regularly

❌ **DON'T:**
- Share your token in chat or commits
- Commit `.env` files with tokens
- Use repository read/write permissions unless needed
- Keep expired tokens in VS Code settings

---

## Example Configuration (VS Code settings.json)

```json
{
  "autoresolve.githubToken": "ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "autoresolve.githubRepo": "alokpal2904/shopstack-platform",
  "autoresolve.incidentsPath": "incidents"
}
```

---

## What Happens When PR is Created

1. **New branch created** with name like: `fix/login-bcrypt-type-error`
2. **All fixed files committed** with your PR title as commit message
3. **Branch pushed to GitHub** (visible in GitHub UI)
4. **Pull Request opened** with:
   - Title: Your provided title
   - Description: Root cause analysis and fix details
   - Head branch: Your new branch
   - Base branch: `main`
5. **Reviewers notified** (if configured in repo)

---

Ready to create PRs! Configure your GitHub token and start resolving incidents. 🚀
