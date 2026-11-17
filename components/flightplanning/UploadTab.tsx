import React, { useMemo, useState } from 'react';
import Button from '@/components/ui/Button';
import { useMissionActions } from '@/hooks/useMissionActions';
import { useToast } from '@/providers/ToastProvider';
import { Drone, HomePoint, ImageFormat, Mission, MissionType, RouteStop, Waypoint } from '@/utils/interfaces';
import { DOCK_TEMPLATES, DockTemplate } from '@/utils/constants';
import { GeneratedRoute, countMembers, estimateFlightMinutes } from '@/utils/routeOptimizer';

// Matches the zenithal waypoint the dashboard builds when you click an annotation
const ZENITHAL_ELEVATION = 70;
const ZENITHAL_PITCH = -90;

const DEFAULT_PREFIX = 'route';

enum FlightType {
  CENITAL = 'Cenital',
  BP = 'BP',
  DETALLE = 'Detalle',
}

enum PointType {
  BATERIA = 'Bateria',
  BES = 'BES',
  PCP = 'PCP',
  SURGENTE = 'Surgente',
  BOMBEO_MECANICO = 'Bombeo Mecánico',
  ROTAFLEX = 'Rotaflex',
  MANIFOLD_PRODUCTOR = 'Manifold Productor',
  MANIFOLD_INYECTOR = 'Manifold Inyector',
  INYECTOR = 'Inyector',
  NO_ACTIVO = 'No Activo',
  CALENTADOR = 'Calentador',
  KIT_QUIMICOS = 'Kit de Químicos',
}

// Flight type is the start of the route name
const FLIGHT_TYPE_PREFIXES: [string, FlightType][] = [
  ['BP-', FlightType.BP],
  ['C-', FlightType.CENITAL],
  ['D-', FlightType.DETALLE],
];

// Point type: the name contains the code anywhere (after the flight prefix).
// Some codes cover several point types (BES- also covers PCP and Surgente).
const POINT_TYPE_CODES: [string, PointType[]][] = [
  ['B-', [PointType.BATERIA]],
  ['BES-', [PointType.BES, PointType.PCP, PointType.SURGENTE]],
  ['BM-', [PointType.BOMBEO_MECANICO, PointType.ROTAFLEX]],
  ['M-', [PointType.MANIFOLD_PRODUCTOR, PointType.MANIFOLD_INYECTOR]],
  ['INY-', [PointType.INYECTOR]],
  ['NA-', [PointType.NO_ACTIVO]],
  ['C-', [PointType.CALENTADOR]],
  ['KQ-', [PointType.KIT_QUIMICOS]],
];

// Longest first, so "BM-" wins over the "M-" inside it
const POINT_TYPE_CODES_LONGEST_FIRST = [...POINT_TYPE_CODES].sort((a, b) => b[0].length - a[0].length);

function flightPrefixOf(upperName: string) {
  return FLIGHT_TYPE_PREFIXES.find(([prefix]) => upperName.startsWith(prefix));
}

function flightTypeFor(routeName: string): FlightType | null {
  return flightPrefixOf(routeName.trim().toUpperCase())?.[1] ?? null;
}

function pointTypesFor(routeName: string): PointType[] {
  const upper = routeName.trim().toUpperCase();
  // Skip the flight prefix so the "C-" of Cenital isn't read as Calentador
  const rest = upper.slice(flightPrefixOf(upper)?.[0].length ?? 0);
  const match = POINT_TYPE_CODES_LONGEST_FIRST.find(([code]) => rest.includes(code));
  return match ? match[1] : [];
}

// Pre-selected point type for multi-option codes, keyed by the start of the
// route name. Still changeable in the dropdown.
const DEFAULT_POINT_TYPES: [string, PointType][] = [
  ['C-BES-', PointType.BES],
  ['C-BM-', PointType.BOMBEO_MECANICO],
];

function defaultPointTypeFor(routeName: string): PointType | undefined {
  const upper = routeName.trim().toUpperCase();
  return DEFAULT_POINT_TYPES.find(([prefix]) => upper.startsWith(prefix))?.[1];
}

const POINT_TABLE_HEADERS = ['Dock', 'Flight type', 'Route', 'Point', 'Point type'];

interface PointRow {
  key: string;
  dock: string;
  flightType: string;
  route: string;
  point: string;
  pointTypeOptions: string[];
  defaultPointType?: string;
}

type UploadState = 'idle' | 'uploading' | 'done' | 'failed';

interface LogEntry {
  at: number;
  message: string;
  failed: boolean;
}

interface UploadTabProps {
  orgId: string;
  projectId: string;
  routes: GeneratedRoute[];
  // Set when a real dock is picked on the Annotations tab — it carries the
  // takeoff reference, drone and payload the mission file needs
  device: Drone | null;
  usingFutureDock: boolean;
  homePoint: HomePoint | null;
}

// Stands in for a dock that doesn't exist yet: model and payload come from the
// chosen template, the takeoff reference from the hand-placed home point.
function toFutureDockDevice(template: DockTemplate, home: HomePoint, projectId: string): Drone {
  const label = `${template.label} (planned)`;

  return {
    deviceSn: `future-${template.id}`,
    projectId,
    deviceModelName: template.label,
    deviceModelKey: template.deviceModelKey,
    deviceProjectCallsign: label,
    deviceOrganizationCallsign: label,
    payloadIndex: template.payloadIndex,
    latitude: home.latitude,
    longitude: home.longitude,
    yaw: 0,
    parent: {
      index: 0,
      deviceSn: `future-${template.id}-dock`,
      deviceModelName: template.label,
      deviceProjectCallsign: label,
      deviceOrganizationCallsign: label,
      latitude: home.latitude,
      longitude: home.longitude,
      // No dock exists to measure, so the takeoff reference sits at ground level
      height: 0,
      droneInDock: true,
    },
  };
}

const toZenithalWaypoint = (
  latitude: number,
  longitude: number,
  isStop: boolean,
  pitchAfterPicture?: number
): Waypoint => ({
  id: crypto.randomUUID(),
  latitude,
  longitude,
  elevation: ZENITHAL_ELEVATION,
  height: ZENITHAL_ELEVATION,
  heading: 0,
  yaw: 0,
  pitch: ZENITHAL_PITCH,
  zoom: 1,
  hoverTime: 0,
  turn: 'CW',
  // Detour vertices are there to steer around a no-fly zone, not to shoot
  type: isStop ? 'picture' : 'default',
  actionGroup: null,
  pitchAfterPicture: isStop ? pitchAfterPicture : undefined,
});

// Uses the avoidance path when one has been computed, so detours survive the
// upload; otherwise it's just the stops.
function toWaypoints(route: GeneratedRoute, pitchAfterPicture?: number): Waypoint[] {
  const isStop = (lon: number, lat: number) =>
    route.points.some(stop => stop.longitude === lon && stop.latitude === lat);

  if (route.path && route.path.length > 2) {
    // path runs home -> ... -> home, and the drone takes off from its dock
    return route.path
      .slice(1, -1)
      .map(([lon, lat]) => toZenithalWaypoint(lat, lon, isStop(lon, lat), pitchAfterPicture));
  }

  return route.points.map((stop: RouteStop) =>
    toZenithalWaypoint(stop.latitude, stop.longitude, true, pitchAfterPicture)
  );
}

export function UploadTab({ orgId, projectId, routes, device, usingFutureDock, homePoint }: UploadTabProps) {
  const { uploadMission, isUploading } = useMissionActions(orgId, projectId);

  const [dockTemplateId, setDockTemplateId] = useState(DOCK_TEMPLATES[0].id);
  const [prefix, setPrefix] = useState('');
  const [customNames, setCustomNames] = useState<Record<string, string>>({});
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [uploadStates, setUploadStates] = useState<Record<string, UploadState>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  // Point type picked in the combo, for rows whose code allows more than one
  const [pointTypeChoices, setPointTypeChoices] = useState<Record<string, string>>({});
  // Extra gimbal move appended after each picture, for these uploads only
  const [pitchAfterEnabled, setPitchAfterEnabled] = useState(true);
  const [pitchAfter, setPitchAfter] = useState(-30);
  const { showToast } = useToast();

  const template = DOCK_TEMPLATES.find(candidate => candidate.id === dockTemplateId) || DOCK_TEMPLATES[0];

  // A real dock brings its own everything; a future one is assembled from the
  // chosen model plus the hand-placed home point
  const uploadDevice: Drone | null = usingFutureDock
    ? (homePoint ? toFutureDockDevice(template, homePoint, projectId) : null)
    : device;

  // A hand-typed name wins; everything else follows the prefix
  const nameFor = (route: GeneratedRoute, index: number) =>
    customNames[route.id] ?? `${prefix.trim() || DEFAULT_PREFIX}${String(index + 1).padStart(2, '0')}`;

  const dockName = uploadDevice
    ? (uploadDevice.parent?.deviceProjectCallsign || uploadDevice.deviceProjectCallsign)
    : '';

  const pointRows: PointRow[] = routes.flatMap((route, index) => {
    const routeName = nameFor(route, index);
    const flightType = flightTypeFor(routeName) ?? '';
    const pointTypeOptions = pointTypesFor(routeName);
    const defaultPointType = defaultPointTypeFor(routeName);

    return route.points.map(stop => ({
      key: `${route.id}-${stop.id}`,
      dock: dockName,
      flightType,
      route: routeName,
      point: stop.name,
      pointTypeOptions,
      defaultPointType,
    }));
  });

  // Rows with several options copy the picked one, else the route's default,
  // else empty
  const pointTypeOf = (row: PointRow) =>
    row.pointTypeOptions.length > 1
      ? (pointTypeChoices[row.key] ?? row.defaultPointType ?? '')
      : (row.pointTypeOptions[0] ?? '');

  const copyPointTable = async () => {
    const lines = [
      POINT_TABLE_HEADERS,
      ...pointRows.map(row => [row.dock, row.flightType, row.route, row.point, pointTypeOf(row)]),
    ].map(cells => cells.join('\t'));

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Table copied', `${pointRows.length} rows`, { type: 'success', duration: 2000 });
    } catch (err) {
      showToast('Could not copy table', String(err), { type: 'error' });
    }
  };

  const addLog = (message: string, failed = false) =>
    setLog(prev => [{ at: Date.now(), message, failed }, ...prev].slice(0, 100));

  const uploadRoute = async (route: GeneratedRoute, index: number) => {
    if (!uploadDevice) return;

    const name = nameFor(route, index);
    setUploadStates(prev => ({ ...prev, [route.id]: 'uploading' }));
    addLog(`Uploading ${name}…`);

    const mission: Mission = {
      id: crypto.randomUUID(),
      name,
      orgId,
      projectId,
      device: uploadDevice,
      createdDate: Date.now(),
      updatedDate: Date.now(),
      fhUploadDate: Date.now(),
      imageFormat: [ImageFormat.VISIBLE],
      missionType: MissionType.ZENITHAL,
      waypoints: toWaypoints(route, pitchAfterEnabled ? pitchAfter : undefined),
    };

    const ok = await uploadMission(mission);
    setUploadStates(prev => ({ ...prev, [route.id]: ok ? 'done' : 'failed' }));
    addLog(ok ? `${name} uploaded` : `${name} failed to upload`, !ok);
    return ok;
  };

  const uploadAll = async () => {
    for (let index = 0; index < routes.length; index++) {
      await uploadRoute(routes[index], index);
    }
  };

  const totals = useMemo(() => ({
    stops: routes.reduce((sum, route) => sum + route.points.length, 0),
    members: routes.reduce((sum, route) => sum + countMembers(route.points), 0),
    km: routes.reduce((sum, route) => sum + route.totalDistanceMeters, 0) / 1000,
    minutes: routes.reduce(
      (sum, route) => sum + estimateFlightMinutes(route.totalDistanceMeters, countMembers(route.points)),
      0
    ),
  }), [routes]);

  const stateLabel: Record<UploadState, string> = {
    idle: '—', uploading: '…', done: '✓', failed: '✕',
  };

  if (routes.length === 0) {
    return (
      <div className="planning-split">
        <div className="planning-panel">
          <div className="optimization-controls">
            <h3 style={{ margin: '0 0 12px' }}>Upload</h3>
            <p className="optimization-hint">
              No routes yet — generate them on the Flight Optimization tab first.
            </p>
          </div>
        </div>
        <div className="planning-report" />
      </div>
    );
  }

  return (
    <div className="planning-split">
      <div className="planning-panel">
        <div className="optimization-controls">
          <h3 style={{ margin: '0 0 12px' }}>Upload</h3>

          {usingFutureDock && (
            <div className="upload-field">
              <label>Dock</label>
              <select value={dockTemplateId} onChange={e => setDockTemplateId(e.target.value)}>
                {DOCK_TEMPLATES.map(option => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </div>
          )}

          <div className="upload-field">
            <label>Prefix</label>
            <input
              type="text"
              value={prefix}
              placeholder={DEFAULT_PREFIX}
              onChange={e => setPrefix(e.target.value)}
            />
          </div>

          <div className="upload-field">
            <label title="Adds a gimbal rotation after every picture in these uploads">
              <input
                type="checkbox"
                checked={pitchAfterEnabled}
                onChange={e => setPitchAfterEnabled(e.target.checked)}
              />
              {' '}Pitch after picture
            </label>
            <input
              type="number"
              min={-90}
              max={30}
              step={1}
              style={{ width: 125 }}
              value={pitchAfter}
              disabled={!pitchAfterEnabled}
              onChange={e => {
                const value = Number(e.target.value);
                if (Number.isFinite(value)) setPitchAfter(Math.max(-90, Math.min(30, value)));
              }}
            />
          </div>

          <Button
            variant="primary"
            onClick={uploadAll}
            disabled={!uploadDevice || isUploading}
            isLoading={isUploading}
            requireConfirm
            confirmText={`Upload all ${routes.length} to FlightHub?`}
            confirmVariant="warning"
          >
            Upload all
          </Button>

          <p className="optimization-hint">
            {uploadDevice
              ? 'Double-click a name to rename it. Routes can only be uploaded here, not edited.'
              : usingFutureDock
                ? 'Set the start/end point on the Annotations map — a future dock takes off from it.'
                : 'Pick a dock on the Annotations tab — the mission file is built from it.'}
          </p>
        </div>

        <div className="route-list">
          {routes.map((route, index) => {
            const name = nameFor(route, index);
            const state = uploadStates[route.id] || 'idle';

            return (
              <div key={route.id} className="route-item">
                <div className="route-header-row">
                  <span className="route-header upload-row">
                    <span className="route-swatch" style={{ background: route.color }} />

                    {editingRouteId === route.id ? (
                      <input
                        className="route-name-input"
                        autoFocus
                        defaultValue={name}
                        onBlur={e => {
                          const next = e.target.value.trim();
                          setCustomNames(prev => ({ ...prev, [route.id]: next || name }));
                          setEditingRouteId(null);
                        }}
                        onKeyDown={e => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                          if (e.key === 'Escape') setEditingRouteId(null);
                        }}
                      />
                    ) : (
                      <span
                        className="route-name"
                        title="Double-click to rename"
                        onDoubleClick={() => setEditingRouteId(route.id)}
                      >
                        {name}
                      </span>
                    )}

                    <span className="route-meta">
                      {route.points.length} pts · {(route.totalDistanceMeters / 1000).toFixed(2)} km
                      {` ${stateLabel[state]}`}
                    </span>
                  </span>

                  <button
                    className="icon-button"
                    title="Upload this route to FlightHub"
                    disabled={!uploadDevice || isUploading}
                    onClick={() => uploadRoute(route, index)}
                  >
                    ↥
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="planning-report">
        <h4>Summary</h4>
        <div className="config-summary">
          <div><span>Routes</span><span>{routes.length}</span></div>
          <div><span>Stops</span><span>{totals.stops}</span></div>
          <div><span>Annotations</span><span>{totals.members}</span></div>
          <div><span>Total distance</span><span>{totals.km.toFixed(2)} km</span></div>
          <div><span>Estimated flight</span><span>~{Math.round(totals.minutes)} min</span></div>
        </div>

        <table className="report-table">
          <thead>
            <tr><th>Route</th><th>Stops</th><th>km</th><th>min</th><th>Upload</th></tr>
          </thead>
          <tbody>
            {routes.map((route, index) => (
              <tr key={route.id}>
                <td>{nameFor(route, index)}</td>
                <td>{route.points.length}</td>
                <td>{(route.totalDistanceMeters / 1000).toFixed(2)}</td>
                <td>{Math.round(estimateFlightMinutes(route.totalDistanceMeters, countMembers(route.points)))}</td>
                <td>{stateLabel[uploadStates[route.id] || 'idle']}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h4 style={{ marginTop: 32 }}>Relations</h4>
        <table className="report-table">
          <thead>
            <tr>{POINT_TABLE_HEADERS.map(header => <th key={header}>{header}</th>)}</tr>
          </thead>
          <tbody>
            {pointRows.map(row => (
              <tr key={row.key}>
                <td>{row.dock || '—'}</td>
                <td>{row.flightType || '—'}</td>
                <td>{row.route}</td>
                <td>{row.point}</td>
                <td>
                  {row.pointTypeOptions.length > 1 ? (
                    <select
                      value={pointTypeOf(row)}
                      onChange={e => setPointTypeChoices(prev => ({ ...prev, [row.key]: e.target.value }))}
                    >
                      <option value="">—</option>
                      {row.pointTypeOptions.map(option => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  ) : (
                    row.pointTypeOptions[0] ?? '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginTop: 12, marginBottom: 32 }}>
          <Button variant="outline" onClick={copyPointTable}>Copy table</Button>
        </div>

        <h4>Upload log</h4>
        {log.length === 0 && <p className="optimization-hint">Nothing uploaded yet.</p>}
        <ul className="upload-log">
          {log.map(entry => (
            <li key={entry.at} className={entry.failed ? 'failed' : undefined}>
              <span className="log-time">{new Date(entry.at).toLocaleTimeString()}</span>
              {entry.message}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
