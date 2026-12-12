import { openDb } from "../lib/db.mjs";
import { verifyChain } from "../lib/chain.mjs";
const db = openDb();
const r = verifyChain(db);
console.log(JSON.stringify(r, null, 2));
process.exit(r.intact ? 0 : 1);
