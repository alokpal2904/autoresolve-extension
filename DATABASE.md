# AutoResolve Incident Database

## Overview
The AutoResolve extension now includes a SQLite database to track incident resolution history. This allows you to see which incidents have been resolved, are in progress, or failed.

## Database Schema

### incidents table
```sql
CREATE TABLE incidents (
  id TEXT PRIMARY KEY,                          -- Incident ID (e.g., INC-001)
  issue_description TEXT NOT NULL,              -- Description of the issue
  resolution_description TEXT,                  -- How it was resolved
  status TEXT NOT NULL DEFAULT 'pending',       -- Status: pending, in_progress, resolved, failed
  created_at TEXT NOT NULL,                     -- When the incident was created
  updated_at TEXT NOT NULL                      -- When the incident was last updated
)
```

## Status Values
- **⏳ pending** - Incident has not been worked on
- **🔄 in_progress** - Incident is currently being resolved
- **✅ resolved** - Incident has been successfully resolved
- **❌ failed** - Incident resolution failed

## Database Location
The SQLite database is stored at:
```
<workspace-root>/.autoresolve.db
```

## Pre-populated Resolved Incidents
The following incidents are pre-populated as "resolved":
- **INC-001** - Database connection timeout → Fixed connection pool settings
- **INC-002** - Memory leak in event handler → Fixed event listener cleanup
- **INC-003** - API rate limiting error → Implemented exponential backoff strategy
- **INC-008** - Session expiration bug → Updated token refresh logic
- **INC-105** - UI rendering performance → Optimized re-render cycles with React.memo

## UI Updates
The incident dropdown now displays status badges:
- Severity badge (🔴🟠🟡🟢) 
- Status badge (⏳🔄✅❌)
- Incident ID, title, and service

Example: `[INC-001] 🔴 ✅ Database timeout — auth-service`

## API Reference

### initializeDatabase(workspacePath)
Initializes the database and creates the incidents table. Called automatically on extension activation.

### getIncidentRecord(incidentId)
Retrieves a single incident record from the database.

```typescript
const record = await getIncidentRecord("INC-001");
// Returns: { id, issue_description, resolution_description, status, created_at, updated_at }
```

### getAllIncidents()
Retrieves all incident records from the database.

```typescript
const allIncidents = await getAllIncidents();
```

### updateIncidentStatus(incidentId, status, resolutionDescription?)
Updates an incident's status and optionally its resolution description.

```typescript
await updateIncidentStatus("INC-001", "resolved", "Applied the fix to connection pool");
```

## Programmatic Usage

To update incident status from the webview or extension code:

```typescript
// Send message from webview
vscode.postMessage({
  type: "updateStatus",
  incidentId: "INC-001",
  status: "resolved",
  resolution: "Fixed the database connection issue"
});
```

## Integration with Agent Workflow
When the agent completes a resolution (full workflow or validate step), the incident status can be automatically updated to "resolved" with the resolution description.

## Database Persistence
The database persists across VS Code sessions and extension reloads. It's designed to survive the extension being deactivated and reactivated.
