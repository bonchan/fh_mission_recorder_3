import { type DjiKmzData } from 'dji-kmz-parser';
import { ControllerModel } from '@/components/controller/ControllerDriver';


export enum ViewContext {
  SIDEPANEL = 'sidepanel',
  DASHBOARD = 'dashboard',
  COCKPIT = 'cockpit',
}

export enum MissionType {
  WAYPOINT = 'waypoint',
  ZENITHAL = 'zenithal',
  CLAMP = 'clamp',
}

export enum ImageFormat {
  VISIBLE = 'visable',
  INFRARED = 'ir',
}

export interface SyncMetadata {
  id: string;
  lastUpdated: number;
}

export interface AppSettings {
  id: string;
  circleBuffer: number;
  safeSecurityHeight: number;
  selectedRemote: ControllerModel;
  maxPoints: number;
  maxDistanceKm: number;
  clusterRadiusMeters: number;
  // Comma-separated name prefixes; matching points still belong to their
  // cluster but are left out of its centroid
  centroidExcludedPrefixes: string;
}

export interface Dock {
  index: number;
  deviceSn: string;
  deviceModelName: string;
  deviceProjectCallsign: string;
  deviceOrganizationCallsign: string;
  longitude: number;
  latitude: number;
  height: number;
  droneInDock: boolean;
}

export interface Drone {
  deviceSn: string;
  projectId: string;
  deviceModelName: string;
  deviceModelKey: string;
  deviceProjectCallsign: string;
  deviceOrganizationCallsign: string;
  payloadIndex: string;
  longitude: number;
  latitude: number;
  yaw: number;
  parent: Dock | null;
}

export interface FlatDevice {
  id: string; // Unique ID for React keys
  hostSn: string;
  hostModel: string;
  hostCallsign: string;
  hostStatus: string;

  parentIndex: number;
  parentSn: string;
  parentModel: string;
  parentCallsign: string;
  parentStatus: string;

  rawHost: any;
  rawParent: any;
  [key: string]: any;
}

export const ROUTE_SAFETY_STATUSES = [
  'UNKNOWN',
  'SAFE',
  'AREA_WARNING',
  'PATH_COMPROMISED'
] as const;

export type RouteSafetyStatus = typeof ROUTE_SAFETY_STATUSES[number];

export interface FlightRouteHeader {
  id: string;
  projectId: string;
  name: string;
  updateTime: number;
  lastValidated?: number;
  syncStatus: 'PENDING' | 'SYNCED' | 'READY' | 'FAILED';
  safetyStatus: RouteSafetyStatus;
  isExecutionRoute: boolean | false;
  kmzWithoutResUrl: string | null;
  url: string | null;
  waylinePointNums: number | null;
  startLat: number | null;
  startLon: number | null;
  distance: number | null;
}

export interface RouteCollisionResult {
  compromised: boolean;
  modifiedData: DjiKmzData | null;
}

export interface FlightRouteData {
  routeId: string;
  originalData: DjiKmzData;
  modifiedData: DjiKmzData | null;
}

export interface FlightRoute extends FlightRouteHeader {
  data?: FlightRouteData;
  originalWaypoints: WaypointMini[];
  modifiedWaypoints: WaypointMini[];
}

export interface Annotation {
  id: string;
  projectId: string;
  name: string;
  longitude: number;
  latitude: number;
  color: string;
  isCompromised?: boolean;
}

export interface AnnotationFlag {
  id: string;
  projectId: string;
  isCompromised: boolean;
}

// ==========================================
// FLIGHT PLANNING — annotation folder tree
// Mirrors FlightHub's /element-groups response: a flat list of group
// nodes keyed by `pid` (parent group id, null/undefined for a root folder).
// ==========================================

export interface AnnotationGroupRaw {
  id: string;
  name: string;
  pid: string | null;
  order: number;
  type: number;
  is_lock: boolean;
  is_distributed: boolean;
  tri_state: string;
  create_time: number;
  elements: any[];
}

export interface PlanningAnnotation {
  id: string;
  groupId: string;
  name: string;
  longitude: number;
  latitude: number;
  color: string;
}

export interface AnnotationGroupNode extends AnnotationGroupRaw {
  children: AnnotationGroupNode[];
  annotations: PlanningAnnotation[];
}

export interface FlightArea {
  id: string;
  name: string;
  status: string;
  type: string;
  content: FlightAreaContent;
  color: string;
}

export interface FlightAreaContent {
  type: string;
  geometry: FlightAreaContentGeometry
}

export interface FlightAreaContentGeometry {
  type: string;
  radius: number | null;
  coordinates: any;
}

// What the drone actually flies to: a single annotation, or several nearby ones
// merged and photographed from their shared centroid. A plain point is just a
// stop with one member, so routing never has to special-case clusters.
export interface RouteStop {
  id: string;
  latitude: number;
  longitude: number;
  name: string;
  members: PlanningAnnotation[];
}

export interface PolygonGeometry {
  type: 'Polygon';
  coordinates: number[][][];
}

// Single start/end point every generated route departs from and returns to
export interface HomePoint {
  latitude: number;
  longitude: number;
}

export interface MapView {
  center: [number, number];
  zoom: number;
}

export interface Still {
  id: string;
  projectId: string;
  deviceSn: string;
  canvasId: string;
  capturedAt: number;
  dataUrl: string;
}

// export interface FlightArea {
//   id: string;
//   projectId: string;
//   name: string;
//   enabled: boolean;
//   type: string;
//   geometry: Geometry;
//   color: string;
// }

// export interface Geometry {
//   type: string;
//   coordinates: number[];
//   radius?: number;
// }

export interface LiveDroneData {
  timestamp: number;
  sn: string;
  latitude: number;
  longitude: number;
  elevation: number;
  yaw: number;
  pitch: number;
  zoom: number;
  cameraMode: number;
  trigger: boolean;
}

export interface LiveWaypointData {
  latitude: number;
  longitude: number;
  altitude: number;
  heading: number;
  gimbalPitch: number;
  zoomFactor: number;
}

export interface Mission {
  id: string;
  name: string;
  orgId: string;
  projectId: string;
  device: Drone;
  createdDate: number;
  updatedDate: number;
  fhUploadDate: number;
  imageFormat: ImageFormat[];
  // author: string | null;
  // isExpanded: boolean;
  missionType: MissionType;
  waypoints: Waypoint[];
}

export type WaypointType = 'default' | 'picture' | 'security' | 'hover';
export type TurnType = 'CW' | 'CCW';

export interface WaypointMini {
  id: string;
  index: number;
  longitude: number;
  latitude: number;
}

export interface Waypoint {
  id: string;
  longitude: number;
  latitude: number;
  elevation: number;
  height: number;
  heading: number;
  yaw: number;
  pitch: number;
  zoom: number;
  hoverTime: number;
  turn: TurnType;
  type: WaypointType;
  actionGroup: any | null;
  imageId?: string | null;
  tagIds?: string[];
  // When set on a picture waypoint, the gimbal is rotated to this pitch after
  // the shot. Only the flight-planning upload sets it.
  pitchAfterPicture?: number;
}

export type MissionMap = Record<string, Mission[]>;

export interface SimulatorConnectParams {
  dockSn?: string;
  droneSn?: string;
  startLat?: number;
  startLon?: number;
}

export type TagCategory = 'flight_route' | 'location' | 'asset' | 'intention';

export interface TagOption {
  id: string;
  name: string;
  category: TagCategory;
}

export const TAG_OPTIONS: TagOption[] = [
  { id: 'ccdefa98-fbd4-4db6-952d-6622f848f111', name: 'cenital', category: 'flight_route' },
  { id: 'fa698daa-463d-428f-beb2-9dd2700e177b', name: 'detalle', category: 'flight_route' },
  { id: '3a803446-e8f5-4d98-9cd2-9d2de5ba0fec', name: 'boca_pozo', category: 'flight_route' },
  { id: '520d8efe-efb7-49b1-86c2-8b1d1f7c7e21', name: 'transformadores', category: 'flight_route' },
  { id: 'a6c2c7d4-75dc-48fa-8b4b-62924ba68537', name: 'bateria', category: 'location' },
  { id: '7f661ff3-d8c3-4b6a-8cc0-8719935929c3', name: 'pias', category: 'location' },
  { id: '587429ba-2a05-456c-8f7b-ff3f1bdc8a93', name: 'pad', category: 'location' },
  { id: '98276b6a-7108-490d-b67a-cbd19c3ff2f9', name: 'powerline', category: 'location' },
  { id: '0852f4d4-7c34-48ae-9f59-c78280e8189e', name: 'rgb', category: 'intention' },
  { id: '6c9177e5-7c34-421d-b78c-b78b1266fe45', name: 'thermal', category: 'intention' },
  { id: 'fa5a93b1-974e-4295-8bf5-6d88ac70e353', name: 'aib', category: 'asset' },
  { id: '9ae53eaf-5046-4773-9d25-8004f40277a0', name: 'aib_front', category: 'asset' },
  { id: '20b83f60-7f23-43ae-80c3-2f0a5661b82c', name: 'aib_beltguard', category: 'asset' },
  { id: '12cb2e43-2a94-419d-9f9d-3d764c08a6d8', name: 'aib_side', category: 'asset' },
  { id: '396cd4b1-5d88-496b-93db-53f4186dc13b', name: 'rotaflex_front', category: 'asset' },
  { id: '16fd5428-cdbe-4d22-b74e-55c0ef5f8d62', name: 'rotaflex_back', category: 'asset' },
  { id: 'de9d1c49-dc89-4be0-8e5e-ca36e234d7a0', name: 'kit_side', category: 'asset' },
  { id: '54086d6f-0bba-44da-ada4-22cb09a1cad1', name: 'kit_pump', category: 'asset' },
  { id: '08dcbbb2-ebcb-47d0-b31c-11991266247f', name: 'heater_front', category: 'asset' },
  { id: 'c182db7c-e091-4bfa-b5b7-166dd89b03e6', name: 'heater_back', category: 'asset' },
  { id: '3615b633-c20a-41d1-af35-27d2e75ea7a9', name: 'heater_side', category: 'asset' },
  { id: '2a17d118-621f-41d9-a52a-bb0dbfbfd920', name: 'manifold', category: 'asset' },
  { id: '15f660cc-d1b1-46c3-8e6a-6ca2c0b6f40f', name: 'pcp_R', category: 'asset' },
  { id: '62a8431d-b3d2-48b9-b1c4-7888b5609192', name: 'pcp_L', category: 'asset' },
  { id: '19916a20-5fc6-4665-933c-c4c2190cb81c', name: 'bes_R', category: 'asset' },
  { id: '6abe8961-ca20-4c45-b856-8b68b0071dee', name: 'bes_L', category: 'asset' },
  { id: '600d755e-cb2a-4e1d-8768-293ace086360', name: 'plift_R', category: 'asset' },
  { id: '9ccaa459-6f00-42bf-b42e-94737ed35021', name: 'plift_L', category: 'asset' },
  { id: '1d6ac5ff-4871-4b06-ae05-06bb4930bb74', name: 'production_R', category: 'asset' },
  { id: '34695dc1-7ba8-4b4f-8d60-fe5917cb4ecf', name: 'production_L', category: 'asset' },
  { id: '476d8c90-a5c0-494c-876e-491d12ff76c7', name: 'pcp', category: 'asset' },
  { id: 'a1d825af-e73a-4dde-a916-fd521bae69d4', name: 'bes', category: 'asset' },
  { id: '7ebcf6b2-44be-4993-946c-4627aac25629', name: 'plift', category: 'asset' },
  { id: 'e43acfdd-1759-47c8-844d-6e43acd28638', name: 'injector', category: 'asset' },
];

// --- ANNOTATION MANAGER ---

/** One point of the oil field KMZ. Empty fields are kept as ''. */
export interface KmzPoint {
  folder: string;
  name: string;
  latitude: number;
  longitude: number;
  // Null if the file doesn't have it
  altitude: number | null;
  fields: Record<string, string>;
}

export interface KmzFolder {
  name: string;
  pointCount: number;
  // Field -> value -> how many points have it. '' counts the empty ones.
  fields: Map<string, Map<string, number>>;
}

export interface KmzData {
  fileName: string;
  points: KmzPoint[];
  // Only folders that have points
  folders: KmzFolder[];
  // Everything in the file, including lines and polygons
  placemarkCount: number;
  // Points left out because their coordinates couldn't be read
  invalidPointCount: number;
}

/** A point matches when its field has one of the values. '' is an empty field. */
export interface RuleCondition {
  field: string;
  op: 'in';
  values: string[];
}

export interface AnnotationRule {
  name: string;
  color: string;
  // A disabled rule keeps its place in the list, but matches nothing
  enabled: boolean;
  // No folders means any folder
  folders: string[];
  // All of them must match
  conditions: RuleCondition[];
}

/** The content of rules.json. */
export interface AnnotationRuleSet {
  version: 1;
  polygonPrefix: string;
  // In priority order: the first rule that matches a point gets it
  rules: AnnotationRule[];
}

/** A polygon from FlightHub that can be used to filter points. */
export interface DronePolygon {
  id: string;
  name: string;
  color: string;
  // Type and status of a flight area. Empty for annotations.
  note: string;
  // Drawn as a circle in FlightHub. Its rings are an approximation.
  isCircle: boolean;
  // Closed, [lon, lat], the first one is the outline and the rest are holes
  rings: number[][][];
  areaKm2: number;
}

/** Which shapes the polygon list shows. */
export interface ShownShapes {
  polygons: boolean;
  circles: boolean;
}

export interface PolygonFolder {
  id: string;
  name: string;
  polygons: DronePolygon[];
  children: PolygonFolder[];
}
