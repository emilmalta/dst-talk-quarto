"""Record API answers for topicpage.js's offline fallback.

Usage:  python3 tools/record_offline.py [KEYS] [OUT]
        (defaults: tools/offline-keys.txt,
                   _extensions/topicpage/assets/offline.json)

KEYS has one request per line, written the way topicpage.js keys them:
  tableinfo FOLK1AM da
  data {"table":"FOLK1AM","format":"JSONSTAT",...}
To find the keys a page needs, open it and run, in the browser console,
  Object.keys(topicpage.recorded).join("\\n")
or just call topicpage.saveFixture(), which downloads the fixture directly.
"""
import json
import subprocess
import sys

API = "https://api.statbank.dk/v1"


# curl rather than urllib: python.org's Python on macOS ships without root
# certificates until you run its "Install Certificates" script.
def fetch(key):
    kind, rest = key.split(" ", 1)
    if kind == "tableinfo":
        table, lang = rest.split(" ")
        cmd = ["curl", "-sSf", f"{API}/tableinfo/{table}?format=JSON&lang={lang}"]
    elif kind == "data":
        cmd = ["curl", "-sSf", "-H", "content-type: application/json",
               "--data-binary", rest, f"{API}/data"]
    else:
        raise ValueError(f"unknown key: {key}")
    out = subprocess.run(cmd, check=True, capture_output=True).stdout
    return json.loads(out)


def main():
    keys_path = sys.argv[1] if len(sys.argv) > 1 else "tools/offline-keys.txt"
    out = (sys.argv[2] if len(sys.argv) > 2
           else "_extensions/topicpage/assets/offline.json")
    with open(keys_path, encoding="utf-8") as f:
        keys = [k.strip() for k in f if k.strip() and not k.startswith("#")]
    fixture = {}
    for key in keys:
        fixture[key] = fetch(key)
        print("ok ", key[:70])
    with open(out, "w", encoding="utf-8") as f:
        json.dump(fixture, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(fixture)} answers -> {out}")


if __name__ == "__main__":
    main()
