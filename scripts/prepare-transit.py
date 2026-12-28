"""Build a local stop index from the same Geofabrik OSM extract as GraphHopper."""
import json
from collections import Counter
from pathlib import Path

import osmium


folder = Path("temp/routing")
source = folder / "south-korea.osm.pbf"
target = folder / "transit.json"
if not source.exists():
    raise SystemExit("npm run routes:prepare 를 먼저 실행하세요.")


def read_lines():
    for relation in osmium.FileProcessor(source, osmium.osm.RELATION):
        tags = relation.tags
        mode = tags.get("route")
        if tags.get("type") != "route" or any(
            tags.get(k) == "yes" for k in ("disused", "construction", "proposed")
        ):
            continue
        if mode not in ("bus", "subway", "light_rail") and not (
            mode == "train" and tags.get("service") == "commuter"
        ):
            continue
        # PTv2 often describes each station twice, once as a stop and once as a platform.
        groups = [[], []]
        for node in relation.members:
            if node.type != "n":
                continue
            role = node.role
            if role.startswith("platform"):
                group = groups[0]
            elif role.startswith("stop") or role in ("bus_stop", "start_stop"):
                group = groups[1]
            else:
                continue
            group.append((node.ref, role))
        members = max(groups, key=len)
        if len(members) < 2:
            continue
        name = tags.get("name:ko") or tags.get("name", "")
        label = (tags.get("ref") if mode == "bus" else name.split(":")[0]) or name or tags.get("ref")
        if label:
            yield ("BUS" if mode == "bus" else "SUBWAY", label, tags.get("to"), members)


lines = list(read_lines())
needed = {ref for _, _, _, members in lines for ref, _ in members}
nodes = {}
for node in osmium.FileProcessor(source, osmium.osm.NODE):
    if node.id in needed and node.location.valid():
        label = node.tags.get("name:ko") or node.tags.get("name")
        if label:
            nodes[node.id] = (label, node.location.lat, node.location.lon)

result = []
for mode, label, direction, members in lines:
    stops = []
    for ref, role in members:
        if ref in nodes:
            name, latitude, longitude = nodes[ref]
            stops.append(dict(name=name, latitude=latitude, longitude=longitude,
                              board="exit_only" not in role, exit="entry_only" not in role))
    if len(stops) >= 2:
        result.append(dict(mode=mode, line=label, direction=direction or stops[-1]["name"], stops=stops))
if not result:
    raise SystemExit("정류장 정보가 없습니다.")
pending = target.with_suffix(".json.part")
pending.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
pending.replace(target)
print("OpenStreetMap 정류장 인덱스", dict(Counter(x["mode"] for x in result)))
