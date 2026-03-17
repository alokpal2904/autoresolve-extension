import * as sqlite3 from "sqlite3";
import * as path from "path";
import * as fs from "fs";

export interface IncidentRecord {
  id: string;
  issue_description: string;
  resolution_description: string;
  status: "pending" | "in_progress" | "resolved" | "failed";
  created_at: string;
  updated_at: string;
}

let db: sqlite3.Database;

export function initializeDatabase(workspacePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const dbPath = path.join(workspacePath, ".autoresolve.db");
    
    db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        reject(err);
        return;
      }

      console.log("Database opened at:", dbPath);

      db.run(
        `CREATE TABLE IF NOT EXISTS incidents (
          id TEXT PRIMARY KEY,
          issue_description TEXT NOT NULL,
          resolution_description TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        (err) => {
          if (err) {
            reject(err);
          } else {
            console.log("Incidents table ready");
            seedResolvedIncidents().then(resolve).catch(reject);
          }
        }
      );
    });
  });
}

async function seedResolvedIncidents(): Promise<void> {
  const resolvedIncidents = [
    { id: "INC-001", issue: "Database connection timeout", resolution: "Updated connection pool settings" },
    { id: "INC-002", issue: "Memory leak in event handler", resolution: "Fixed event listener cleanup" },
    { id: "INC-003", issue: "API rate limiting error", resolution: "Implemented exponential backoff strategy" },
    { id: "INC-008", issue: "Session expiration bug", resolution: "Updated token refresh logic" },
    { id: "INC-105", issue: "UI rendering performance", resolution: "Optimized re-render cycles with React.memo" },
  ];

  return new Promise((resolve, reject) => {
    const now = new Date().toISOString();
    
    db.serialize(() => {
      resolvedIncidents.forEach((inc) => {
        db.run(
          `INSERT OR IGNORE INTO incidents (id, issue_description, resolution_description, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [inc.id, inc.issue, inc.resolution, "resolved", now, now],
          (err: Error | null) => {
            if (err) {
              console.error("Error seeding incident:", inc.id, err);
            } else {
              console.log("Seeded incident:", inc.id);
            }
          }
        );
      });

      // Call a final query to ensure all inserts complete before resolving
      db.run("SELECT COUNT(*) FROM incidents", (err) => {
        if (err) {
          reject(err);
        } else {
          console.log("Database seeding complete");
          resolve();
        }
      });
    });
  });
}

export function getIncidentRecord(incidentId: string): Promise<IncidentRecord | null> {
  return new Promise((resolve, reject) => {
    db.get(
      `SELECT * FROM incidents WHERE id = ?`,
      [incidentId],
      (err, row: any) => {
        if (err) reject(err);
        else resolve(row || null);
      }
    );
  });
}

export function getAllIncidents(): Promise<IncidentRecord[]> {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM incidents ORDER BY id`,
      (err, rows: any[]) => {
        if (err) reject(err);
        else resolve(rows || []);
      }
    );
  });
}

export function updateIncidentStatus(
  incidentId: string,
  status: "pending" | "in_progress" | "resolved" | "failed",
  resolutionDescription?: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const now = new Date().toISOString();
    const updateQuery = resolutionDescription
      ? `UPDATE incidents SET status = ?, resolution_description = ?, updated_at = ? WHERE id = ?`
      : `UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?`;
    
    const params = resolutionDescription
      ? [status, resolutionDescription, now, incidentId]
      : [status, now, incidentId];

    db.run(updateQuery, params, function(err) {
      if (err) reject(err);
      else if (this.changes === 0) {
        // Incident not found, create new record
        db.run(
          `INSERT INTO incidents (id, issue_description, resolution_description, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [incidentId, "", resolutionDescription || "", status, now, now],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      } else {
        resolve();
      }
    });
  });
}

export function closeDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (db) {
      db.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    } else {
      resolve();
    }
  });
}
