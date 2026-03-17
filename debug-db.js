const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const dbPath = path.join(__dirname, ".autoresolve.db");

console.log("Testing database initialization...\n");

// Simulate the initializeDatabase function
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error("Database error:", err);
    process.exit(1);
  }

  console.log("✓ Database opened at:", dbPath);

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
        console.error("Table creation error:", err);
        process.exit(1);
      }

      console.log("✓ Incidents table created");

      // Seed resolved incidents
      const resolvedIncidents = [
        { id: "INC-001", issue: "Database connection timeout", resolution: "Updated connection pool settings" },
        { id: "INC-002", issue: "Memory leak in event handler", resolution: "Fixed event listener cleanup" },
        { id: "INC-003", issue: "API rate limiting error", resolution: "Implemented exponential backoff strategy" },
        { id: "INC-008", issue: "Session expiration bug", resolution: "Updated token refresh logic" },
        { id: "INC-105", issue: "UI rendering performance", resolution: "Optimized re-render cycles with React.memo" },
      ];

      const now = new Date().toISOString();

      db.serialize(() => {
        resolvedIncidents.forEach((inc) => {
          db.run(
            `INSERT OR IGNORE INTO incidents (id, issue_description, resolution_description, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [inc.id, inc.issue, inc.resolution, "resolved", now, now],
            (err) => {
              if (err) {
                console.error("✗ Error seeding incident:", inc.id, err);
              } else {
                console.log("✓ Seeded incident:", inc.id);
              }
            }
          );
        });

        // Query to verify seeding completed
        db.run("SELECT COUNT(*) FROM incidents", (err) => {
          if (err) {
            console.error("✗ Error finalizing:", err);
          } else {
            console.log("✓ Database seeding complete\n");
          }

          // Now display the incidents
          console.log("--- Incidents in Database ---\n");
          db.all(
            "SELECT id, status, issue_description, resolution_description FROM incidents ORDER BY id",
            (err, rows) => {
              if (err) {
                console.error("Query error:", err);
              } else {
                console.table(rows);
              }
              db.close();
            }
          );
        });
      });
    }
  );
});

