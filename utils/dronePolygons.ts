import * as turf from '@turf/turf';
import { flightAreaCentre, flightAreaRings } from '@/utils/flightAreas';
import { AnnotationGroupNode, AnnotationGroupRaw, DronePolygon, FlightArea, KmzPoint, PolygonFolder, ShownShapes } from '@/utils/interfaces';
import { buildAnnotationTree } from '@/utils/mapper';
import { matchesSearch } from '@/utils/search';

// Finds every polygon that could be a drone's area. FlightHub has two places for
// them: annotations, in folders, and flight areas, in a flat list.

export interface PolygonSource {
  root: PolygonFolder;
  // Polygons left out because their shape couldn't be read
  unreadableCount: number;
}

const byName = (a: DronePolygon, b: DronePolygon) => a.name.localeCompare(b.name, undefined, { numeric: true });

// Closed GeoJSON rings, [lon, lat]. A circle is turned into a polygon.
function toRings(geometry: { coordinates: any; radius?: number | null }): number[][][] | null {
  if (geometry.radius != null) {
    const centre = flightAreaCentre(geometry.coordinates);
    if (!centre) return null;
    return turf.circle(centre, geometry.radius, { units: 'meters', steps: 64 }).geometry.coordinates;
  }

  const rings = flightAreaRings(geometry.coordinates);
  if (!rings) return null;

  return rings.map(ring => {
    const [first] = ring;
    const last = ring[ring.length - 1];
    return first[0] === last[0] && first[1] === last[1] ? ring : [...ring, first];
  });
}

// Null if turf rejects the shape, for example with fewer than 3 corners
function toDronePolygon(
  parts: Pick<DronePolygon, 'id' | 'name' | 'color' | 'note'>,
  geometry: { coordinates: any; radius?: number | null }
): DronePolygon | null {
  try {
    const rings = toRings(geometry);
    if (!rings) return null;
    const areaKm2 = turf.area(turf.polygon(rings)) / 1e6;
    return Number.isFinite(areaKm2) ? { ...parts, isCircle: geometry.radius != null, rings, areaKm2 } : null;
  } catch {
    return null;
  }
}

export function findAnnotationPolygons(rawGroups: AnnotationGroupRaw[]): PolygonSource {
  let unreadableCount = 0;

  const toFolder = (node: AnnotationGroupNode): PolygonFolder => {
    const polygons: DronePolygon[] = [];

    // buildAnnotationTree only converts points, but it keeps the raw elements
    for (const element of node.elements || []) {
      const content = element?.resource?.content;
      const geometry = content?.geometry;
      if (geometry?.type !== 'Polygon' && geometry?.type !== 'MultiPolygon' && geometry?.radius == null) continue;

      const polygon = toDronePolygon(
        {
          id: `annotation-${element.id}`,
          name: element.name || '(no name)',
          color: content.properties?.color || '#e74c3c',
          note: '',
        },
        geometry
      );
      if (polygon) polygons.push(polygon);
      else unreadableCount++;
    }

    return {
      id: node.id,
      name: node.name || '(no name)',
      polygons: polygons.sort(byName),
      children: node.children.map(toFolder),
    };
  };

  const children = buildAnnotationTree(rawGroups).map(toFolder);
  return { root: { id: 'annotations', name: 'Annotations', polygons: [], children }, unreadableCount };
}

/** Everything except no-fly zones. Disabled areas are included, and say so in their note. */
export function findFlightAreaPolygons(areas: FlightArea[]): PolygonSource {
  const polygons: DronePolygon[] = [];
  let unreadableCount = 0;

  for (const area of areas) {
    if (area.type === 'nfz') continue;

    const polygon = toDronePolygon(
      {
        id: `flight-area-${area.id}`,
        name: area.name || '(no name)',
        color: area.color,
        note: area.status === 'enable' ? area.type : `${area.type}, ${area.status}`,
      },
      area.content.geometry
    );
    if (polygon) polygons.push(polygon);
    else unreadableCount++;
  }

  return {
    root: { id: 'flight-areas', name: 'Flight areas', polygons: polygons.sort(byName), children: [] },
    unreadableCount,
  };
}

/** Polygons of a folder and everything below it. */
export function listPolygons(folder: PolygonFolder): DronePolygon[] {
  return [...folder.polygons, ...folder.children.flatMap(listPolygons)];
}

/** Groups of copies inside a polygon. The copies share their location, so the first one decides. */
export function findGroupsInside(groups: KmzPoint[][], polygon: DronePolygon): KmzPoint[][] {
  const shape = turf.polygon(polygon.rings);
  // Lets turf skip far away points without checking every side
  shape.bbox = turf.bbox(shape);
  return groups.filter(([{ longitude, latitude }]) => turf.booleanPointInPolygon([longitude, latitude], shape));
}

export function isShapeShown(polygon: DronePolygon, shapes: ShownShapes): boolean {
  return polygon.isCircle ? shapes.circles : shapes.polygons;
}

export interface PolygonFilter {
  shapes: ShownShapes;
  // What the name has to start with
  prefix: string;
  // What the name has to contain
  search: string;
}

/** Keeps the polygons that pass the whole filter, and drops folders left empty. */
export function filterPolygons(folder: PolygonFolder, filter: PolygonFilter): PolygonFolder {
  const start = filter.prefix.trim().toLowerCase();

  return {
    ...folder,
    polygons: folder.polygons.filter(
      polygon => isShapeShown(polygon, filter.shapes)
        && polygon.name.trim().toLowerCase().startsWith(start)
        && matchesSearch(polygon.name, filter.search)
    ),
    children: folder.children
      .map(child => filterPolygons(child, filter))
      .filter(child => child.polygons.length > 0 || child.children.length > 0),
  };
}
