# Annotation Manager: plan

A new page that filters the oil field's big KMZ down to the points one drone can reach, and exports a clean KML to
import into FlightHub. Today this is done by hand every time a relay station extends a drone's area.

Work through the steps in order, one at a time. Each ends with something the user can test and commit.

## Decisions

- New page, opened from the side panel, with tabs that stay mounted like Flight Planning.
- The loaded file lives only in page memory. Reloading loses it, and that's fine.
- **Polygons are read fresh from FlightHub on every open, like Flight Planning. Never store them in Dexie.**
- Rules are stored in `browser.storage.local`, not Dexie. A new install has none. They can be imported and exported as
  `rules.json`, and edited on the page using what the loaded file contains.
- Only points matter. Ducts and power lines are never loaded.
- Later, not now: comparing with what's already in FlightHub, and uploading directly.

## The file

Sample: `.ignore/kml/20260601_GSJ.kmz` (local, untracked). Don't put real data from it in the repo.

- 16 MB zipped, but **`doc.kml` inside is 231 MB**. Never load it into `DOMParser` or one big string.
- 49,044 placemarks, of which 16,737 are points. The rest are ducts, power lines and a few asset polygons.
- One level of folders: `Pozos Productores`, `Pozos Inyectores`, `Pozos No Activos`, `Pozos Abandonados`, `Plantas`,
  `Baterías`, `Manifold de Petroleo`, `Manifold de Agua`, `Manifold de Gas`, `Reconectadores 13,2 kV`,
  `Seccionadores 13,2 kV`, plus lines and `Asset`.
- `description` is an HTML table of field/value pairs (`<td>field</td> <td>value</td>`). Fields differ per folder.
  Empty values are the text `<Null>`.
- **`Pozos Productores` and `Pozos Inyectores` are exact copies of each other**, and so are `Pozos No Activos` and
  `Pozos Abandonados`. The folder does not say what a well is. The description does:
  - `Tipo prod`: `Inyector de Agua Salada`, `Productor Secundario`, `Productor Primario`, ...
  - `Sistema de extracción`: `Electrosumergible` (BES), `BombeoMecanico`, `PCP`, `Surgente`, `PlungerLift`, `NoPosee`
  - `Estado`: `Activo`, `Abandonado`, ...
- Ignoring the copied folders leaves 9,503 different points.

**Reading it (tested in Node, about 1 second):** open the zip with JSZip, stream `doc.kml` with
`internalStream('uint8array')` and a streaming `TextDecoder`, cut at `</Placemark>`, skip blocks without `<Point>`, and
keep only folder, name, coordinates and the fields. Not tried in the browser yet. If it blocks the page, move it to a
Web Worker (`DOMParser` doesn't exist there, but this doesn't need it).

## Rules

```json
{
  "version": 1,
  "polygonPrefix": "",
  "rules": [
    {
      "name": "BES",
      "color": "#2D8CF0",
      "folders": [],
      "conditions": [{ "field": "Sistema de extracción", "op": "in", "values": ["Electrosumergible"] }]
    },
    {
      "name": "Inyector",
      "color": "#19BE6B",
      "folders": [],
      "conditions": [{ "field": "Tipo prod", "op": "in", "values": ["Inyector de Agua Salada"] }]
    }
  ]
}
```

- `"enabled": false` turns a rule off: it stays in the list but matches nothing. Without it, the rule is on.
- All conditions of a rule must match. Empty `folders` means any folder.
- A point that matches no rule is left out. That's how batteries, plants and electrical equipment are excluded.
- **Order is priority: the first matching rule wins.** BES above Inyector means a point in both stays in BES.
- `polygonPrefix` filters the polygon list by name. Empty shows all of them.

**Duplicates:** same name **and** same location, with latitude and longitude cut to 5 decimals. Keep one, in the
highest-priority rule that matches any of its copies. Same location with another name, or same name elsewhere, is not a
duplicate.

## Steps

1. **Empty page.** Side panel button, `annotationmanagerview`, tabs **Rules** (first) and **Filter** with placeholders.
2. **Load the file.** On the Rules tab. Show progress, then folders with counts, and the fields and values of each
   folder. Nothing is selected or drawn.
3. **Rules.** Add, edit, reorder and delete rules by picking folder, field and values from the loaded file. Show how many
   points each one matches. Import and export `rules.json`, check it on import, save to `browser.storage.local`.
4. **Polygons.** On the Filter tab, a folder tree like `Wells.tsx`, listing every polygon except no-fly zones, from two
   places: annotation polygons (`getAnnotationGroups`, raw, because `buildAnnotationTree` drops them) and flight areas
   whose type isn't no-fly. The drone areas are annotations. Flight areas aren't used today, but stay listed in case.
5. **Filter.** Polygon + rules -> points on the map and in a list grouped by rule, with a separate list of removed
   duplicates. Use a canvas renderer on the map.
6. **Export** a KML with one folder per rule. Check that it imports correctly into FlightHub.
