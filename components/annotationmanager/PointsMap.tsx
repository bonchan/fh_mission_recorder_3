import { RuleEvaluation } from '@/utils/annotationRules';
import { AnnotationRule, DronePolygon, KmzPoint } from '@/utils/interfaces';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { CircleMarker, MapContainer, Polygon, TileLayer, Tooltip, useMap } from 'react-leaflet';

const FOCUS_ZOOM = 17;

interface PointsMapProps {
  polygon: DronePolygon;
  rules: AnnotationRule[];
  evaluation: RuleEvaluation | null;
  // The point clicked in the list. A new object on each click, so clicking twice works.
  focused: { point: KmzPoint } | null;
}

// GeoJSON is [lon, lat]; Leaflet wants [lat, lon]
const toLatLngs = (rings: number[][][]) =>
  rings.map(ring => ring.map(([lon, lat]) => [lat, lon] as L.LatLngTuple));

/** The polygon and the points each rule keeps inside it. */
export function PointsMap({ polygon, rules, evaluation, focused }: PointsMapProps) {
  return (
    // Canvas, because there can be thousands of points
    <MapContainer center={[0, 0]} zoom={2} preferCanvas className="points-map">
      <TileLayer
        attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      />
      <SizeSync />
      <Viewport polygon={polygon} focused={focused} />
      <Polygon
        positions={toLatLngs(polygon.rings)}
        pathOptions={{ color: polygon.color, weight: 3, fill: false }}
        interactive={false}
      />
      {evaluation && <PointsLayer rules={rules} evaluation={evaluation} />}
      {focused && (
        <CircleMarker
          // The permanent tooltip only moves with a new marker
          key={`${focused.point.latitude},${focused.point.longitude},${focused.point.name}`}
          center={[focused.point.latitude, focused.point.longitude]}
          radius={11}
          pathOptions={{ color: '#fff', weight: 3, fill: false }}
          interactive={false}
        >
          <Tooltip permanent direction="top" offset={[0, -10]}>{focused.point.name}</Tooltip>
        </CircleMarker>
      )}
    </MapContainer>
  );
}

// A hidden tab measures 0x0, so the map has to be measured again when it shows
function SizeSync() {
  const map = useMap();

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  return null;
}

function Viewport({ polygon, focused }: Pick<PointsMapProps, 'polygon' | 'focused'>) {
  const map = useMap();

  // By id, so refreshing the polygons doesn't move the map
  useEffect(() => {
    map.fitBounds(L.latLngBounds(toLatLngs(polygon.rings)[0]), { padding: [30, 30], animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, polygon.id]);

  useEffect(() => {
    if (!focused) return;
    const { latitude, longitude } = focused.point;
    map.setView([latitude, longitude], Math.max(map.getZoom(), FOCUS_ZOOM));
  }, [map, focused]);

  return null;
}

// Drawn directly with Leaflet: one React component per point is too slow
function PointsLayer({ rules, evaluation }: { rules: AnnotationRule[]; evaluation: RuleEvaluation }) {
  const map = useMap();

  useEffect(() => {
    const layer = L.layerGroup();

    evaluation.results.forEach(({ matches }, index) => {
      const rule = rules[index];
      for (const { point } of matches) {
        L.circleMarker([point.latitude, point.longitude], {
          radius: 5,
          color: '#fff',
          weight: 1,
          fillColor: rule.color,
          fillOpacity: 1,
        })
          .bindTooltip(() => {
            // As text: Leaflet reads a string as HTML, and the name comes from the file
            const label = document.createElement('span');
            label.textContent = `${point.name} · ${rule.name}`;
            return label;
          })
          .addTo(layer);
      }
    });

    layer.addTo(map);
    return () => { layer.remove(); };
  }, [map, rules, evaluation]);

  return null;
}
