/**
 * Import job applications from a CSV file, for example an existing tracker.
 * The CSV is only read. Rows are matched by job link, or by company and role,
 * so running this again updates rows and never duplicates them.
 */
import fs from "node:fs";
import { closeDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import { importApplicationsCsv } from "@/server/services/career";
import { dbPath } from "@/server/paths";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run import:tracker -- <path to csv>");
  process.exit(2);
}
if (!fs.existsSync(file)) {
  console.error(`File not found: ${file}`);
  process.exit(1);
}

try {
  const r = importApplicationsCsv(fs.readFileSync(file, "utf8"));
  console.log(`Imported into ${dbPath()}`);
  console.log(`  added: ${r.created}\n  updated: ${r.updated}\n  unchanged: ${r.unchanged}\n  new companies: ${r.companiesCreated}\n  skipped: ${r.skipped.length}`);
  for (const s of r.skipped) console.log(`    line ${s.line}: ${s.reason}`);
} catch (e) {
  console.error(e instanceof AppError ? e.message : e);
  process.exitCode = 1;
} finally {
  closeDb();
}
