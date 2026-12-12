import fs from "node:fs";
import path from "node:path";
import { GROUPS, MATRIX } from "../lib/matrix.mjs";

// Regenerates docs/MATRIX.md from lib/matrix.mjs and the last test run's
// coverage. Deterministic on purpose: no timestamp, so a regeneration on any
// day produces the same bytes and the diff stays meaningful.

let cov = {};
try {
  cov = JSON.parse(fs.readFileSync("test/coverage.json", "utf8"));
} catch {
  cov = {};
}

const statusOf = (r) =>
  r.blocked ? "blocked" : cov[r.test] === "pass" ? "proven" : "specified";

const rows = MATRIX.map((r) => ({ ...r, status: statusOf(r) }));
const counts = rows.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
const cell = (r) => (r.test ? (r.blocked ? `${r.test} *(blocked)*` : r.test) : "—");

const lines = [];
lines.push("# Coverage matrix");
lines.push("");
lines.push(
  "Every row of the scenario and edge case matrix in the PRD, plus the rows the build added, with one badge per row: what a passing test covers tonight, what is defined and waiting, and what cannot be tested without a sandbox."
);
lines.push("");
lines.push("Badges, as the PRD defines them (section 6.8):");
lines.push("");
lines.push("- **proven**: a test in the suite passes for this row.");
lines.push("- **specified**: the behaviour is defined, no passing test yet.");
lines.push("- **blocked**: needs a live Stripe sandbox key, or an account we do not have.");
lines.push("");
lines.push(
  "Test ids are the PRD's, section 20. Generated from `lib/matrix.mjs` and `test/coverage.json` by `npm run gen-matrix`; do not edit this page by hand."
);
lines.push("");
lines.push("| | Rows |");
lines.push("|---|---|");
lines.push(`| proven | ${counts.proven || 0} |`);
lines.push(`| specified | ${counts.specified || 0} |`);
lines.push(`| blocked | ${counts.blocked || 0} |`);
lines.push(`| **total** | **${rows.length}** |`);
lines.push("");

for (const g of GROUPS) {
  const inGroup = rows.filter((r) => r.group === g.id);
  if (!inGroup.length) continue;
  lines.push(`### ${g.id === "build" ? g.title : `${g.id} ${g.title}`}`);
  lines.push("");
  if (g.kind === "build") {
    lines.push("| ID | Actor | State | Test | Status |");
    lines.push("|---|---|---|---|---|");
    for (const r of inGroup) {
      lines.push(`| ${r.id} | ${r.actor} | ${r.state} | ${cell(r)} | ${r.status} |`);
    }
  } else if (g.kind === "actor") {
    lines.push("| ID | Actor | State | What the user sees | What the system does | Test | Status |");
    lines.push("|---|---|---|---|---|---|---|");
    for (const r of inGroup) {
      lines.push(
        `| ${r.id} | ${r.actor} | ${r.state} | ${r.sees} | ${r.does} | ${cell(r)} | ${r.status} |`
      );
    }
  } else {
    lines.push("| ID | Condition | What the user sees | What the system does | Test | Status |");
    lines.push("|---|---|---|---|---|---|");
    for (const r of inGroup) {
      lines.push(`| ${r.id} | ${r.state} | ${r.sees} | ${r.does} | ${cell(r)} | ${r.status} |`);
    }
  }
  lines.push("");
}

fs.writeFileSync(path.join("docs", "MATRIX.md"), lines.join("\n"));
console.log("wrote docs/MATRIX.md", JSON.stringify(counts), rows.length, "rows");
