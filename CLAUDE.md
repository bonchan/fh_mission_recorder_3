# panel-3: Chrome extension for DJI FlightHub 2

Adds mission recording, flight planning, route safety checks and remote-controller input on top of
`fh.dji.com`. It has no backend: it calls FlightHub's private web API with the logged-in user's session
and keeps its own data in IndexedDB.

Stack: WXT 0.20 (MV3), React 19, TypeScript, Dexie, Leaflet, deck.gl/MapLibre, Turf.

Known bugs and cleanup candidates: [docs/TECH_DEBT.md](docs/TECH_DEBT.md). Read it before touching an area
listed there. Don't fix items from it as a side effect of other work.

In progress: the Annotation Manager page. Plan and decisions in [docs/annotation-manager.md](docs/annotation-manager.md).

## Commands

```
pnpm dev        # dev build with reload, output in .output/chrome-mv3-dev
pnpm build      # production build, output in .output/chrome-mv3
pnpm zip        # packaged zip in .output/
pnpm compile    # type check
```

- There are no tests and no linter. `pnpm compile` is the only automatic check, and it **already fails with
  10 errors** (6 in `MapDisplay.tsx`, 3 in `HidControllerDriver.ts`, 1 in `fhApi.ts`). Don't add new ones.
- `dji-kmz-parser` is a local link to the sibling repo `../dji_kmz_parser` and is consumed from its `dist/`.
  After changing it, run `pnpm build` there. Because the link is relative, a git worktree or cloud checkout of
  this repo can't resolve it without extra setup. Work in the main folder.
- After reloading the extension, refresh open FlightHub tabs: their old content scripts are disconnected.
- The version lives in `package.json` and is written into generated mission files.

## Real-world effects

This is used with real drones and a live FlightHub account. Uploading creates real routes, and `DISPATCH_KEY` /
`ZOOM_STEP` control the drone in an open cockpit. Never trigger these to test something without asking first.
Be extra careful in `wpml-generator.ts`, `mission-transformer.ts`, `geo.ts` and `useFlightHubKeyboard.ts`.

## How the parts talk

```
Extension page or side panel (React)
  -> hooks/useMessage.ts           browser.tabs.sendMessage({ action, orgId, projectId, ... })
  -> entrypoints/global.content.ts runs in the FlightHub tab, one handler per action
  -> services/fhApi.ts             fetch, using the page's localStorage token and zone
```

- **`fhApi` only works inside a FlightHub tab.** It reads `x-auth-token`, `uranus:zone_id` and
  `uranus:be-config` from that page's localStorage. Extension pages must go through `useMessage`, and a
  FlightHub tab for the same project must be open.
- Two message styles: `action` goes to content scripts (plus debugger and telemetry messages); `type: 'OPEN_*'`
  goes to the background script to open a page.
- `browser` is the plain Chrome API, without a promise polyfill. An async listener must call `sendResponse` and
  `return true`. Always answer, also on error: wrap new handlers in try/catch like `GET_ALL_ROUTES_FOR_PREFIX`.
  Many older handlers don't, so a failed API call never gets a proper reply.

### Entrypoints

| Path | What it is |
|---|---|
| `background.ts` | Side panel per tab, opens pages, optional telemetry through `chrome.debugger` |
| `global.content.ts` | On every FlightHub page: API proxy, key presses, zoom, cockpit DOM readings |
| `cockpit.content.tsx` | Captures a still from the live video. Only registers if the page **loads** on a cockpit URL |
| `plan_create.content.tsx` | Dock, weather and Kp popup on FlightHub's create-plan page |
| `sidepanelview/` | Main entry for the user: missions, controller, buttons to the other pages |
| `dashboard/` | Mission editor: waypoints, 3D map, export and upload |
| `flightplanningview/` | Annotations -> optimized routes -> manual edits -> upload |
| `flightroutesview/` | Existing FlightHub routes checked against "compromised" annotations |
| `settingsview/`, `adminview/` | Settings, backup/restore; raw device data |

Views live in `entrypoints/<page>/` and their tabs in `components/<area>/`.

### Data

- `utils/db.ts` defines the Dexie database `P3DB`. `hooks/useDatabase.ts` holds all queries and writes, and is
  reactive through `useLiveQuery`, so pages update each other.
- `hooks/useSync.ts` does fetch -> save, with a cache age: annotations and flight areas 5 min, topologies 12 h.
  Pass `true` to force a refresh.
- To change the schema, add a new `this.version(n + 1)`. Never edit an existing version: users have real data.
- Backup and restore cover every table automatically. Restore replaces the content of each table in the file.
- Topologies are stored almost raw. Convert them with `toDockDroneList` / `toFlatDeviceList` in `utils/mapper.tsx`.

## Recipes

**New page**
1. Create `entrypoints/<name>view/` with `index.html`, `main.tsx` and `<Name>View.tsx`. Copy `flightplanningview`,
   the most recent page. WXT picks it up as `/<name>view.html`; the manifest needs no change.
2. In `background.ts`, add an `OPEN_<NAME>_DASHBOARD` branch like the others, including `registry.set`.
3. Add a button that calls `openPage('OPEN_<NAME>_DASHBOARD', undefined, sourceTabId)`, usually in `SidePanelView.tsx`.
4. Read `orgId`, `projectId`, `sourceTabId` and `debugMode` from the URL. Wrap the view in `ToastProvider`, and in
   `ExtensionDataProvider` only if it uses simulator data.

**New FlightHub call**: method in `fhApi.ts` -> handler in `global.content.ts` -> function in `useMessage.ts`.
Add `useSync` and `useDatabase` only if it needs caching. Endpoints are undocumented, so get the exact request and
response from the browser's network tab. Don't guess them.

## Domain notes

- **Coordinates:** FlightHub, GeoJSON and Turf use `[lon, lat]`; Leaflet uses `[lat, lon]`. This is the easiest
  mistake to make here.
- **Topology item:** `host` is the drone and `parents[0]` is the dock. The drone's last state stays after power-off,
  so read live values from the dock. Dock and drone `mode_code` values mean different things.
- **Waypoint:** `heading` is the aircraft and `yaw` is the gimbal. `elevation` is what gets exported as height,
  relative to the takeoff point; `height` is not used for that.
- **WPML:** `visable` is DJI's own spelling. Leave it. Upload order: storage credentials -> S3 -> duplicate-name
  check -> import callback (`useMissionActions.ts`).
- **Annotations** come from `element-groups`: a flat list of folders linked by `pid`, each with `elements`. Geometry
  is in `element.resource.content.geometry`, colour in `.properties.color`. Two ways to read them:
  - `getAnnotations` / `projectAnnotations`: flat, cached in Dexie, points only, folder information lost.
  - `getAnnotationGroups` + `buildAnnotationTree`: keeps folders, not cached. Shapes other than points
    are dropped here too (`toPlanningAnnotation`); use the raw response if you need them.
  - Only reading exists. There is no create, edit or delete call for annotations yet.
  - "Compromised" is our own flag, stored in `annotations_flags`, not a FlightHub field.
- FlightHub page selectors (`.uranus-*`, `.point-container`, live player ids) break when DJI updates the site. If a
  cockpit or popup feature stops working, check these first.

## Conventions

- Import with `@/`. WXT also auto-imports React hooks and everything exported from files directly in `utils/` and
  `hooks/`, so a name with no import isn't necessarily a mistake. Write explicit imports in new code.
- Use `createLogger('Name')` instead of `console`, and `useToast()` for user messages.
- Reuse `components/ui/` (`Button` has `requireConfirm` for destructive actions).
- Styling is mostly inline and dark, with one CSS file per page. There is no UI library.
- Shared types go in `utils/interfaces.ts`, API-to-app conversions in `utils/mapper.tsx`.
- `OPEN_FLIGT_*` is misspelled everywhere consistently. Rename all of it or none.
- `.ignore/` is a local, untracked reference folder. It contains a 26 MB FlightHub bundle: search it, never open it whole.
