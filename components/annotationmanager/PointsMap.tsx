import { RuleEvaluation, SelectedMatch } from '@/utils/annotationRules';
import { AnnotationRule, DronePolygon, KmzPoint } from '@/utils/interfaces';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Polygon, TileLayer, Tooltip, useMap } from 'react-leaflet';

const FOCUS_ZOOM = 17;

// Each name is an element of its own, so thousands at once would freeze the page
const MAX_NAMES_SHOWN = 400;

export interface MapFocus {
  point: KmzPoint;
  // From the list, zoom in on the point. From the map, only make sure it can be seen.
  zoomIn: boolean;
}

interface PointsMapProps {
  polygon: DronePolygon;
  rules: AnnotationRule[];
  evaluation: RuleEvaluation | null;
  selected: SelectedMatch | null;
  // A new object on each click, so clicking the same point again works
  focus: MapFocus | null;
  onSelect: (point: KmzPoint) => void;
}

// As an element, because Leaflet reads a string as HTML and the names come from the file
function createLabel(text: string): HTMLElement {
  const label = document.createElement('span');
  label.textContent = text;
  return label;
}

// GeoJSON is [lon, lat]; Leaflet wants [lat, lon]
const toLatLngs = (rings: number[][][]) =>
  rings.map(ring => ring.map(([lon, lat]) => [lat, lon] as L.LatLngTuple));

/** The polygon and the points each rule keeps inside it. */
export function PointsMap({ polygon, rules, evaluation, selected, focus, onSelect }: PointsMapProps) {
  const [isShowingNames, setIsShowingNames] = useState(false);
  const [namesInView, setNamesInView] = useState(0);
  const point = selected?.match.point;

  return (
    <>
      {/* Canvas, because there can be thousands of points */}
      <MapContainer center={[0, 0]} zoom={2} preferCanvas className="points-map">
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        />
        <SizeSync />
        <Viewport polygon={polygon} focus={focus} />
        <Polygon
          positions={toLatLngs(polygon.rings)}
          pathOptions={{ color: polygon.color, weight: 3, fill: false }}
          interactive={false}
        />
        {evaluation && <PointsLayer rules={rules} evaluation={evaluation} onSelect={onSelect} />}
        {evaluation && isShowingNames && (
          <NamesLayer evaluation={evaluation} skippedPoint={point} onCount={setNamesInView} />
        )}
        {point && (
          <CircleMarker
            // The permanent tooltip only moves with a new marker
            key={`${point.latitude},${point.longitude},${point.name}`}
            center={[point.latitude, point.longitude]}
            radius={11}
            pathOptions={{ color: '#fff', weight: 3, fill: false }}
            interactive={false}
          >
            <Tooltip permanent direction="top" offset={[0, -10]}>{point.name}</Tooltip>
          </CircleMarker>
        )}
      </MapContainer>

      <div className="map-menu">
        <label>
          <input
            type="checkbox"
            checked={isShowingNames}
            onChange={event => setIsShowingNames(event.target.checked)}
          />
          Show names
        </label>
        {isShowingNames && namesInView > MAX_NAMES_SHOWN && (
          <p>Zoom in to see them: there are {namesInView.toLocaleString()} points in view.</p>
        )}
      </div>
    </>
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

function Viewport({ polygon, focus }: Pick<PointsMapProps, 'polygon' | 'focus'>) {
  const map = useMap();

  // By id, so refreshing the polygons doesn't move the map
  useEffect(() => {
    map.fitBounds(L.latLngBounds(toLatLngs(polygon.rings)[0]), { padding: [30, 30], animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, polygon.id]);

  useEffect(() => {
    if (!focus) return;
    const position: L.LatLngTuple = [focus.point.latitude, focus.point.longitude];
    if (focus.zoomIn) map.setView(position, Math.max(map.getZoom(), FOCUS_ZOOM));
    else map.panInside(position, { padding: [40, 40] });
  }, [map, focus]);

  return null;
}

// Drawn directly with Leaflet: one React component per point is too slow
interface PointsLayerProps {
  rules: AnnotationRule[];
  evaluation: RuleEvaluation;
  onSelect: (point: KmzPoint) => void;
}

function PointsLayer({ rules, evaluation, onSelect }: PointsLayerProps) {
  const map = useMap();

  useEffect(() => {
    const layer = L.layerGroup();

    evaluation.results.forEach(({ matches }, index) => {
      const rule = rules[index];
      for (const { point } of matches) {
        const marker = L.circleMarker([point.latitude, point.longitude], {
          radius: 6,
          color: '#fff',
          weight: 1,
          fillColor: rule.color,
          fillOpacity: 1,
        })
          .bindTooltip(() => createLabel(`${point.name} · ${rule.name}`))
          .on('click', () => {
            // The selected point gets a label of its own
            marker.closeTooltip();
            onSelect(point);
          })
          .addTo(layer);
      }
    });

    layer.addTo(map);
    return () => { layer.remove(); };
  }, [map, rules, evaluation, onSelect]);

  return null;
}

interface NamesLayerProps {
  evaluation: RuleEvaluation;
  // The selected point already shows its name
  skippedPoint: KmzPoint | undefined;
  // How many points are in view, also when they are too many to show
  onCount: (count: number) => void;
}

// Only the names in view, updated each time the map stops moving
function NamesLayer({ evaluation, skippedPoint, onCount }: NamesLayerProps) {
  const map = useMap();

  useEffect(() => {
    const layer = L.layerGroup().addTo(map);

    const draw = () => {
      layer.clearLayers();
      const bounds = map.getBounds();
      const inView = evaluation.results
        .flatMap(({ matches }) => matches.map(({ point }) => point))
        .filter(({ latitude, longitude }) => bounds.contains([latitude, longitude]));

      onCount(inView.length);
      if (inView.length > MAX_NAMES_SHOWN) return;

      for (const point of inView) {
        if (point === skippedPoint) continue;
        L.tooltip({ permanent: true, direction: 'right', offset: [6, 0], className: 'point-name' })
          .setLatLng([point.latitude, point.longitude])
          .setContent(createLabel(point.name))
          .addTo(layer);
      }
    };

    draw();
    map.on('moveend', draw);
    return () => {
      map.off('moveend', draw);
      layer.remove();
    };
  }, [map, evaluation, skippedPoint, onCount]);

  return null;
}
