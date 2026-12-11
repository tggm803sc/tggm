"""Wire the 721 East second floor into the apartment scene.

`apartment-scene.js` is too large for a single API write, so this script makes
the four small edits that call the new modules and return their data. It also
makes the doorway scan height aware, so a wall above a door is not read as a
narrower door.

Idempotent: a second run finds the work done and exits 0.
"""
import pathlib
import sys

SCENE = pathlib.Path('world/src/world/game/apartment-scene.js')
WALK = pathlib.Path('world/src/world/game/walkability.js')


def patch(path, pairs):
    text = path.read_text(encoding='utf8')
    changed = False
    for old, new in pairs:
        if new in text:
            continue
        if text.count(old) != 1:
            sys.exit(f'{path}: anchor not found exactly once: {old[:70]!r}')
        text = text.replace(old, new)
        changed = True
    if changed:
        path.write_text(text, encoding='utf8')
    print(f'{path}: {"patched" if changed else "already applied"}')


patch(SCENE, [
    (
        "import { buildComplexEdge } from './apartment-edge.js';",
        "import { buildComplexEdge } from './apartment-edge.js';\n"
        "import { buildApartmentFloors } from './apartment-floors.js';\n"
        "import { buildApartmentUnits } from './apartment-units.js';",
    ),
    (
        "  const complexEdge = buildComplexEdge({ root, colliders, withLight: lights >= 3 });",
        "  const complexEdge = buildComplexEdge({ root, colliders, withLight: lights >= 3 });\n"
        "  // The second floor above the laundry, its stair, units 2A/2C and floors 3-4.\n"
        "  const apartmentFloors = buildApartmentFloors({ root, colliders });\n"
        "  const apartmentUnits = buildApartmentUnits({ root, colliders });",
    ),
    (
        "    complexEdge,\n    doors: apartmentDoors,",
        "    complexEdge,\n    apartmentFloors,\n    apartmentUnits,\n    doors: apartmentDoors,",
    ),
    (
        "    grounds,\n    unit,",
        "    grounds: [...grounds, ...apartmentFloors.grounds],\n    unit,",
    ),
])

patch(WALK, [
    (
        "  for (const box of colliders || []) {\n    if (vertical) {",
        "  for (const box of colliders || []) {\n"
        "    // A wall that starts above head height is a storey above, not a doorway\n"
        "    // obstruction: the courtyard door is still 1.6 m wide under the new floor.\n"
        "    const bottom = box.y ?? box.minY ?? 0;\n"
        "    if (bottom >= 2.0) continue;\n"
        "    if (vertical) {",
    ),
])
