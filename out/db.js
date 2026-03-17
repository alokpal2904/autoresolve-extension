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
exports.initializeDatabase = initializeDatabase;
exports.getIncidentRecord = getIncidentRecord;
exports.getAllIncidents = getAllIncidents;
exports.updateIncidentStatus = updateIncidentStatus;
exports.closeDatabase = closeDatabase;
const sqlite3 = __importStar(require("sqlite3"));
const path = __importStar(require("path"));
let db;
function initializeDatabase(workspacePath) {
    return new Promise((resolve, reject) => {
        const dbPath = path.join(workspacePath, ".autoresolve.db");
        db = new sqlite3.Database(dbPath, (err) => {
            if (err) {
                reject(err);
                return;
            }
            console.log("Database opened at:", dbPath);
            db.run(`CREATE TABLE IF NOT EXISTS incidents (
          id TEXT PRIMARY KEY,
          issue_description TEXT NOT NULL,
          resolution_description TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`, (err) => {
                if (err) {
                    reject(err);
                }
                else {
                    console.log("Incidents table ready");
                    seedResolvedIncidents().then(resolve).catch(reject);
                }
            });
        });
    });
}
async function seedResolvedIncidents() {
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
                db.run(`INSERT OR IGNORE INTO incidents (id, issue_description, resolution_description, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`, [inc.id, inc.issue, inc.resolution, "resolved", now, now], (err) => {
                    if (err) {
                        console.error("Error seeding incident:", inc.id, err);
                    }
                    else {
                        console.log("Seeded incident:", inc.id);
                    }
                });
            });
            // Call a final query to ensure all inserts complete before resolving
            db.run("SELECT COUNT(*) FROM incidents", (err) => {
                if (err) {
                    reject(err);
                }
                else {
                    console.log("Database seeding complete");
                    resolve();
                }
            });
        });
    });
}
function getIncidentRecord(incidentId) {
    return new Promise((resolve, reject) => {
        db.get(`SELECT * FROM incidents WHERE id = ?`, [incidentId], (err, row) => {
            if (err)
                reject(err);
            else
                resolve(row || null);
        });
    });
}
function getAllIncidents() {
    return new Promise((resolve, reject) => {
        db.all(`SELECT * FROM incidents ORDER BY id`, (err, rows) => {
            if (err)
                reject(err);
            else
                resolve(rows || []);
        });
    });
}
function updateIncidentStatus(incidentId, status, resolutionDescription) {
    return new Promise((resolve, reject) => {
        const now = new Date().toISOString();
        const updateQuery = resolutionDescription
            ? `UPDATE incidents SET status = ?, resolution_description = ?, updated_at = ? WHERE id = ?`
            : `UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?`;
        const params = resolutionDescription
            ? [status, resolutionDescription, now, incidentId]
            : [status, now, incidentId];
        db.run(updateQuery, params, function (err) {
            if (err)
                reject(err);
            else if (this.changes === 0) {
                // Incident not found, create new record
                db.run(`INSERT INTO incidents (id, issue_description, resolution_description, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`, [incidentId, "", resolutionDescription || "", status, now, now], (err) => {
                    if (err)
                        reject(err);
                    else
                        resolve();
                });
            }
            else {
                resolve();
            }
        });
    });
}
function closeDatabase() {
    return new Promise((resolve, reject) => {
        if (db) {
            db.close((err) => {
                if (err)
                    reject(err);
                else
                    resolve();
            });
        }
        else {
            resolve();
        }
    });
}
//# sourceMappingURL=db.js.map