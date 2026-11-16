import fs from "node:fs";

/** Start every run from an empty database. */
export default function globalSetup() {
  fs.rmSync(".e2e/data", { recursive: true, force: true });
}
