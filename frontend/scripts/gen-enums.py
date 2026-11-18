#!/usr/bin/env python3
"""Hasilkan src/generated/enums.ts dari field ber-choices model Django (satu sumber kebenaran). --check: bandingkan saja."""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(__file__).resolve().parents[1] / "src" / "generated" / "enums.ts"
CODE = r'''
import json
from django.apps import apps
out = {}
for m in apps.get_models():
    if not m.__module__.startswith("apps."):
        continue
    for f in m._meta.get_fields():
        if getattr(f, "concrete", False) and getattr(f, "choices", None):
            out[m.__name__ + "." + f.name] = [str(c[0]) for c in f.flatchoices]
print("<<<ENUMS" + json.dumps(out, sort_keys=True) + "ENUMS>>>")
'''
r = subprocess.run(["docker", "compose", "run", "--rm", "-T", "--no-deps", "django-api", "python", "manage.py", "shell", "-c", CODE],
                   cwd=ROOT, capture_output=True, text=True)
if r.returncode != 0 or "<<<ENUMS" not in r.stdout:
    sys.exit("GAGAL membaca enum dari Django:\n" + r.stderr[-1500:])
data = json.loads(r.stdout.split("<<<ENUMS", 1)[1].split("ENUMS>>>", 1)[0])
camel = lambda s: "".join(p.capitalize() for p in s.split("_"))
lines, names = ["// GENERATED oleh scripts/gen-enums.py dari model Django. JANGAN diedit tangan.", ""], []
for key, vals in data.items():
    model, field = key.split(".")
    name = model + camel(field)
    assert name not in names, "nama ganda: " + name
    names.append(name)
    lines += [f"export const {name} = {json.dumps(vals)} as const;", f"export type {name} = (typeof {name})[number];", ""]
text = "\n".join(lines)
if "--check" in sys.argv:
    same = OUT.exists() and OUT.read_text() == text
    print("enum sinkron dengan Django" if same else "enum TIDAK sinkron: jalankan npm run gen:enums")
    sys.exit(0 if same else 1)
OUT.write_text(text)
print(f"{len(names)} enum ditulis ke {OUT.relative_to(OUT.parents[2])}")
for n in names: print(" ", n)
