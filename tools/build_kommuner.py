"""
Build _extensions/topicpage/assets/kommuner.topo.json: a small TopoJSON of
Denmark's 99 municipalities, keyed by DST's 3-digit OMRÅDE codes.

Source: github.com/ok-dk/dagi (topojson/kommuner.topojson for the shapes,
geojson/kommuner.geojson for the codes and names; the two list the same
311 polygons in the same order). Data: Geodatastyrelsen & Danske Kommuner,
DAGI/FOT 2014, 1:500.000. The municipality borders have not changed since
2007.

What it does:
  1. simplify every arc with Douglas-Peucker (arcs are shared between
     neighbours, so simplifying arcs keeps borders gap-free)
  2. drop islands that collapse to nothing, but keep each municipality's
     largest polygon (Christiansø is tiny)
  3. merge the polygons of each municipality into one MultiPolygon with
     id = DST code ("0101" -> "101") and a name
  4. write quantized, delta-encoded TopoJSON

Usage: python3 tools/build_kommuner.py kommuner.topojson kommuner.geojson OUT
"""
import json
import math
import sys

TOLERANCE = 0.0025      # degrees of latitude, ~280 m
QUANT = 10000           # quantization grid
KX = math.cos(math.radians(56))  # lon -> roughly equal-area x at 56° N


def decode(topo):
    sc, tr = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for p in arc:
            x += p[0]
            y += p[1]
            pts.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
        arcs.append(pts)
    return arcs


def dp(pts, tol):
    """Douglas-Peucker on (lon, lat), measuring in projected units."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a][0] * KX, pts[a][1]
        bx, by = pts[b][0] * KX, pts[b][1]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        best, idx = 0, None
        for i in range(a + 1, b):
            px, py = pts[i][0] * KX, pts[i][1]
            if norm == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                d = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > best:
                best, idx = d, i
        if idx is not None and best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def ring_points(arcs, idx):
    out = []
    for i in idx:
        out += arcs[i] if i >= 0 else arcs[~i][::-1]
    return out


def area(pts):
    return abs(sum(pts[i][0] * KX * pts[i - 1][1] - pts[i - 1][0] * KX *
                   pts[i][1] for i in range(len(pts)))) / 2


def main(topo_path, geo_path, out_path):
    topo = json.load(open(topo_path))
    geo = json.load(open(geo_path))
    arcs = [dp(a, TOLERANCE) for a in decode(topo)]
    geoms = topo["objects"]["kommuner"]["geometries"]

    by_code = {}
    for g, f in zip(geoms, geo["features"]):
        code = f["properties"]["KOMKODE"].lstrip("0")
        name = f["properties"]["KOMNAVN"]
        outer = ring_points(arcs, g["arcs"][0])
        entry = by_code.setdefault(code, {"name": name, "polys": []})
        entry["polys"].append((area(outer), len(outer), g["arcs"]))

    # keep the largest polygon of each municipality, plus any others that
    # still have an area after simplification
    used = set()
    out_geoms = []
    for code, e in sorted(by_code.items(), key=lambda kv: int(kv[0])):
        polys = sorted(e["polys"], key=lambda p: -p[0])
        kept = [polys[0]] + [p for p in polys[1:]
                             if p[1] >= 4 and p[0] > 2e-5]
        mp = [p[2] for p in kept]
        for poly in mp:
            for r in poly:
                used.update(i if i >= 0 else ~i for i in r)
        out_geoms.append({"type": "MultiPolygon", "id": code,
                          "properties": {"name": e["name"]}, "arcs": mp})

    # renumber used arcs, quantize, delta-encode
    old = sorted(used)
    new_index = {o: n for n, o in enumerate(old)}
    for g in out_geoms:
        g["arcs"] = [[[new_index[i] if i >= 0 else ~new_index[~i]
                       for i in r] for r in poly] for poly in g["arcs"]]
    pts = [p for o in old for p in arcs[o]]
    x0, y0 = min(p[0] for p in pts), min(p[1] for p in pts)
    x1, y1 = max(p[0] for p in pts), max(p[1] for p in pts)
    sx, sy = (x1 - x0) / (QUANT - 1), (y1 - y0) / (QUANT - 1)
    q_arcs = []
    for o in old:
        prev = None
        enc = []
        for lon, lat in arcs[o]:
            q = (round((lon - x0) / sx), round((lat - y0) / sy))
            if prev is None:
                enc.append(list(q))
            elif q != prev:
                enc.append([q[0] - prev[0], q[1] - prev[1]])
            prev = q
        if len(enc) == 1:
            enc.append([0, 0])
        q_arcs.append(enc)

    out = {
        "type": "Topology",
        "transform": {"scale": [sx, sy], "translate": [x0, y0]},
        "objects": {"kommuner": {"type": "GeometryCollection",
                                 "geometries": out_geoms}},
        "arcs": q_arcs,
    }
    json.dump(out, open(out_path, "w"), separators=(",", ":"),
              ensure_ascii=False)
    print(len(out_geoms), "municipalities,", len(q_arcs), "arcs")


if __name__ == "__main__":
    main(*sys.argv[1:4])
