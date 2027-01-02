"""
Makes the files of the private preview page from a web build and the packs.

  EXPO_PUBLIC_SHARE_URL=off npx expo export --clear --platform web --output-dir /tmp/web
  python3 scripts/preview/build.py /tmp/web PACKS PREVIEW

PACKS is the folder pack_pools.py wrote to. PREVIEW is a folder outside this repository, which is
public, with the page's files as they are now: index.html, hard-pack.js and restore.js. app.js and
hard-pack.js are written again, and the fonts in a/. If puzzle-pipeline/private/ has topic_sample.json, those puzzles
are offered as samples.
"""
import json
import re
import sys
from pathlib import Path

web, packs, out = (Path(a).resolve() for a in sys.argv[1:4])
here = Path(__file__).resolve().parents[2]
if here in out.parents:
    raise SystemExit("inside the repository, which is public")

# The page isn't served from the root, so what the build asks for by path is asked for beside it.
app = next((web / "_expo/static/js/web").glob("entry-*.js")).read_text()
assets = set()


def beside(m: re.Match) -> str:
    name = f"{m[1].replace('-', '_')}.{m[2][:6]}.{m[3]}"
    assets.add(name)
    if m[3] == "ttf":  # the page has to hold these too, under the same names
        (out / "a").mkdir(exist_ok=True)
        (out / "a" / name).write_bytes((web / m[0].strip('"/')).read_bytes())
    return f'window.__BASE+"a/{name}"'


app = re.sub(r'"/assets/[^"]*?([^"/]+)\.([0-9a-f]{32})\.(\w+)"', beside, app)
(out / "app.js").write_text(app)

old = json.loads(re.sub(r"^window\.__EXTRA_PACK=|;?\s*$", "", (out / "hard-pack.js").read_text()))
new = {**old, "pools": []}
new.pop("extra", None)  # samples of an earlier build, which have since gone into the game


def add_words(pack: dict) -> None:
    for key, value in pack.items():
        if isinstance(value, dict):
            new[key] = {**new.get(key, {}), **value}
        elif key != "pools":
            new[key] = sorted({*new.get(key, []), *value})


for name in ("easy", "medium", "hard", "expert"):
    pack = json.loads((packs / f"{name}.json").read_text())
    new["pools"] += pack["pools"]
    add_words(pack)
sample = here / "puzzle-pipeline/private/topic_sample.json"
if sample.exists():
    s = json.loads(sample.read_text())
    new["extra"] = s["extra"]
    # What the app and the packs don't know of their words.
    add_words(s.get("words", {}))
(out / "hard-pack.js").write_text(f"window.__EXTRA_PACK={json.dumps(new, ensure_ascii=False, separators=(',', ':'))};")
print(f"app.js {len(app) // 1000} KB, {sum(len(p['puzzles']) for p in new['pools'])} pack puzzles, assets: {len(assets)}")
