# Tech debt

Found by reading the code on 2026-12-23. Nothing here has been fixed, and none of it was reproduced in the running
extension. Remove an item when it's done.

## Likely bugs

1. **The drone always turns clockwise.** `utils/mission-transformer.ts` tests `wp.turn ? "clockwise" : ...`, but
   `turn` is the text `'CW'` or `'CCW'`, so it is always true. `recalculateWaypointTurns`, which would work out the
   shortest turn, is never called either. Changes real flight behaviour, so test it carefully.
2. **Flight areas don't show on the Flight Routes map.** `toFlightArea` doesn't set `projectId`, so the
   `projectFlightAreas` query can't find the saved rows, and old rows are never cleaned up. Fix this together with
   `MapDisplay.tsx`, which still expects the old shape (`fa.geometry`, `fa.enabled`) and would crash once areas
   arrive. This is also the cause of 6 of the 10 type errors. Flight Planning is not affected: it doesn't use the cache.
3. **The telemetry debugger can't be switched off from the dashboard.** `DashboardView` passes the text
   `'DISABLE_WS_DEBUG'` to `toggleDebugger`, which treats any text as "enable". The button is hidden by default
   (`statusOverlay: false`).
4. **"Delete all" and "Remove All Execution" affect every project.** `deleteAllCompromisedAnnotations` and
   `clearAllExecutionRoutes` don't filter by `projectId`.
5. **Failed API calls get no reply.** Most handlers in `global.content.ts` have no try/catch, so with an expired login
   or a network error the page gets a generic channel error or keeps waiting, not the real cause.
6. **Deleting a mission leaves its images behind.** `deleteMission` doesn't delete the related `stills`, which hold
   full PNG images. The database and its backups keep growing.
7. **Names aren't URL-encoded** in `getFlightRoutes` and `duplicateNameStorageUpload` (`fhApi.ts`). A name with `&` or
   `#` breaks the request.
8. **Stills may fail after in-app navigation.** `cockpit.content.tsx` checks the URL once, at page load. Reaching the
   cockpit without a full load means capture isn't registered.
9. **Flight time estimates use 10 m/s, missions are exported at 15 m/s.** The comment on `CRUISE_SPEED_MS`
   (`routeOptimizer.ts`) says they match.
10. **Mission templates are switched off.** The selector is commented out in `MissionItem.tsx` because of the
    `setTemplate(null)` problem. Also, `missionGenerator.ts` updates `yaw` but not `heading`, and the export uses both.

## Structure

- **`useDatabase` does too much (678 lines).** Every component that calls it starts *all* its queries, including every
  still image and the route collision calculation. `useSync` calls it again, and each `MissionItem` uses both. Split it
  by area (missions, routes, annotations, settings). This is probably the biggest performance gain.
- **The page registry in `background.ts` is fragile.** It's kept in memory, so it's lost when Chrome suspends the
  background script, and it holds one page per FlightHub tab, so opening a second page replaces the first.
- **`background.ts` repeats the same block for each page.** A `type -> html file` table would replace five copies.
- **Fixed values are spread around:** security height 70, pitch -30, zenithal 70, clamp 50, speeds, takeoff height.
  Several have a FIXME asking for a config file.
- **Hardcoded tag IDs** in `TAG_OPTIONS` (`interfaces.ts`) and `templates.ts`. They may only be valid for one organization.
- **`DOCK_TEMPLATES` values are unconfirmed**, according to their own comment (`constants.tsx`).
- **Duplicated code:** building a waypoint from telemetry (`MissionItem`, `DashboardView`), parsing live telemetry
  (`background.ts`, `DjiSimulatorService`), and both upload flows in `useMissionActions.ts`.
- **Heavy use of `any`** for FlightHub responses. Typing topologies and element groups would help the most.
- **Two map libraries:** Leaflet for planning and routes, deck.gl/MapLibre for the mission dashboard.
- **`SidePanelView` calls hooks after an early return**, which breaks React's rules. It works because the URL doesn't change.

## Setup

- No automated tests. `geo.ts`, `routeOptimizer.ts`, `flightAreas.ts` and `mission-transformer.ts` are mostly plain
  functions and the best place to start.
- `pnpm compile` fails with 10 errors, which hides new ones.
- `dji-kmz-parser` is linked to a sibling folder, so a fresh clone can't be installed on its own.
- `README.md` is still the WXT template.

## Dead code

- `hooks/useLiveMissions.ts` (fully commented out) and `utils/socketManager.ts` (not used).
- `CockpitOverlay` (its only use is commented out) and the `get*StorageKey` helpers in `utils/utils.ts`.
- Leftover merge block in `useMessage.ts`, and a duplicate `getFlightAreas` in `fhApi.ts` (1 type error).
- `assets/icons/rc_enabled.svg` and `rc_disabled.svg`.
