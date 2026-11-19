// Mencocokkan tabel transisi frontend dengan backend (apps/scheduling/transitions.py) tanpa mengubah backend.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { TRANSITIONS } from "../src/lib/transitions.ts";
const root = new URL("../..", import.meta.url).pathname;
const py = `
import ast, json
tree = ast.parse(open("backend/apps/scheduling/transitions.py").read())
node = next(n for n in tree.body if isinstance(n, ast.Assign) and any(getattr(t, "id", None) == "TRANSITIONS" for t in n.targets))
out = []
for k, v in zip(node.value.keys, node.value.values):
    f, t = (e.attr for e in k.elts)
    d = dict(zip((x.value for x in v.keys), v.values))
    out.append({"from": f, "to": t, "roles": sorted(e.attr for e in d["roles"].elts), "required": sorted(e.value for e in d["required_fields"].elts)})
print(json.dumps(out))`;
const r = spawnSync("python3", ["-c", py], { cwd: root, encoding: "utf8" });
if (r.status !== 0) { console.log("GAGAL membaca backend:\n" + r.stderr); process.exit(1); }
const norm = (xs) => xs.map((x) => `${x.from}>${x.to}|${x.roles.join(",")}|${x.required.join(",")}`).sort();
const back = norm(JSON.parse(r.stdout));
const need = { schedule: ["scheduled_end", "scheduled_start"], notes: ["notes"], null: [] };
const front = norm(TRANSITIONS.map((t) => ({ from: t.from, to: t.to, roles: [...t.roles].sort(), required: need[String(t.needs)] })));
let fail = 0; const check = (ok, m) => { console.log((ok ? "OK    " : "GAGAL ") + m); if (!ok) fail++; };
check(JSON.stringify(front) === JSON.stringify(back), `tabel transisi frontend == backend (${front.length} vs ${back.length} baris)`);
if (JSON.stringify(front) !== JSON.stringify(back)) { console.log(" frontend:", front, "\n backend: ", back); }
const ser = readFileSync(root + "backend/apps/scheduling/serializers.py", "utf8");
const block = ser.split("class WorkOrderTransitionSerializer")[1]?.split(/\nclass /)[0] ?? "";
for (const f of ["to_status", "scheduled_start", "scheduled_end", "notes"]) check(block.includes(f), `WorkOrderTransitionSerializer mendeklarasikan "${f}"`);
process.exit(fail ? 1 : 0);
