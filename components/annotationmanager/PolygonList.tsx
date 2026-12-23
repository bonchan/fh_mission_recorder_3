import Button from '@/components/ui/Button';
import { LoadedPolygons } from '@/hooks/useDronePolygons';
import { filterByPrefix, listPolygons, PolygonSource } from '@/utils/dronePolygons';
import { DronePolygon, PolygonFolder } from '@/utils/interfaces';

interface PolygonListProps {
  // Null until the first load ends
  polygons: LoadedPolygons | null;
  isLoading: boolean;
  onReload: () => void;
  prefix: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Every polygon in the project, to pick the area of one drone. */
export function PolygonList({ polygons, isLoading, onReload, prefix, selectedId, onSelect }: PolygonListProps) {
  return (
    <>
      <div className="panel-header">
        <h2>Polygons</h2>
        <Button variant="outline" width="auto" isLoading={isLoading} onClick={onReload}>Refresh</Button>
      </div>

      <div className="polygon-list">
        {!polygons && <p className="rule-hint">Reading polygons from FlightHub...</p>}
        {polygons && (
          <>
            {prefix.trim() && (
              <p className="rule-hint">Only names that start with "{prefix.trim()}". Change it in the Rules tab.</p>
            )}
            <Source title="Annotations" source={polygons.annotations} {...{ prefix, selectedId, onSelect }} />
            <Source title="Flight areas" source={polygons.flightAreas} {...{ prefix, selectedId, onSelect }} />
          </>
        )}
      </div>
    </>
  );
}

interface SourceProps {
  title: string;
  source: PolygonSource | null;
  prefix: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function Source({ title, source, prefix, selectedId, onSelect }: SourceProps) {
  if (!source) {
    return (
      <section>
        <h3>{title}</h3>
        <p className="rule-problem" role="alert">
          Could not be read. Check that this project is open in FlightHub and that you are logged in, refresh that tab,
          and click Refresh here.
        </p>
      </section>
    );
  }

  const total = listPolygons(source.root).length;
  const visible = filterByPrefix(source.root, prefix);
  const visibleCount = listPolygons(visible).length;

  return (
    <section>
      <h3>
        {title}
        <span className="tree-meta">{visibleCount === total ? total : `${visibleCount} of ${total}`}</span>
      </h3>
      {total === 0 && <p className="rule-hint">No polygons here. If there should be, check that you are logged in to FlightHub.</p>}
      {total > 0 && visibleCount === 0 && <p className="rule-hint">None of the names start that way.</p>}
      <FolderContent folder={visible} selectedId={selectedId} onSelect={onSelect} />
      {source.unreadableCount > 0 && (
        <p className="file-warning">Left out because their shape could not be read: {source.unreadableCount}</p>
      )}
    </section>
  );
}

interface FolderContentProps {
  folder: PolygonFolder;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function FolderContent({ folder, selectedId, onSelect }: FolderContentProps) {
  return (
    <ul className="polygon-folder">
      {folder.polygons.map(polygon => (
        <li key={polygon.id}>
          <PolygonRow polygon={polygon} isSelected={polygon.id === selectedId} onSelect={() => onSelect(polygon.id)} />
        </li>
      ))}
      {folder.children.map(child => (
        <li key={child.id}>
          <div className="polygon-folder-name">{child.name}</div>
          <FolderContent folder={child} selectedId={selectedId} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}

function PolygonRow({ polygon, isSelected, onSelect }: { polygon: DronePolygon; isSelected: boolean; onSelect: () => void }) {
  const area = polygon.areaKm2.toLocaleString(undefined, { maximumFractionDigits: polygon.areaKm2 < 10 ? 2 : 0 });

  return (
    <label className={`polygon-row ${isSelected ? 'selected' : ''}`}>
      <input type="radio" name="drone-polygon" checked={isSelected} onChange={onSelect} />
      <span className="rule-swatch" style={{ backgroundColor: polygon.color }} />
      <span>{polygon.name}</span>
      <span className="tree-meta">{polygon.note && `${polygon.note} · `}{area} km²</span>
    </label>
  );
}
