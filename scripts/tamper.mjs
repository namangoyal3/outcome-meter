import { openDb, dropTriggers, rearmTriggers, allRecords } from "../lib/db.mjs";
import { verifyChain } from "../lib/chain.mjs";
const db = openDb();
const rows = allRecords(db);
if (rows.length < 7) { console.log("seed first: npm run seed"); process.exit(1); }
const target = rows[6];
dropTriggers(db);
db.prepare("UPDATE records SET answer_excerpt = ? WHERE id = ?").run("edited after the fact", target.id);
rearmTriggers(db);
const r = verifyChain(db);
console.log(`tampered with record 7 (${target.id}) as the table owner.`);
console.log(JSON.stringify(r, null, 2));
console.log(r.intact ? "UNEXPECTED: chain still verifies" : "expected: the chain caught it at index " + r.first_bad_index);
