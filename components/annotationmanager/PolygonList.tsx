import Button from '@/components/ui/Button';
import SearchInput from '@/components/ui/SearchInput';
import { LoadedPolygons } from '@/hooks/useDronePolygons';
import { filterPolygons, isShapeShown, listPolygons, PolygonFilter, PolygonSource } from '@/utils/dronePolygons';
import { DronePolygon, PolygonFolder, ShownShapes } from '@/utils/interfaces';
import { useState } from 'react';

// With fewer characters almost every name matches
const MIN_SEARCH_LENGTH = 3;

interface PolygonListProps {
  // Null until the first load ends
  polygons: LoadedPolygons | null;
  isLoading: boolean;
  onReload: () => void;
  prefix: string;
  shapes: ShownShapes;
  onShapesChange: (shapes: ShownShapes) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Every polygon in the project, to pick the area of one drone. */
export function PolygonList({
  polygons, isLoading, onReload, prefix, shapes, onShapesChange, selectedId, onSelect,
}: PolygonListProps) {
  const [query, setQuery] = useState('');

  const search = query.trim().length >= MIN_SEARCH_LENGTH ? query.trim() : '';
  const filter: PolygonFilter = { shapes, prefix, search };

  return (
    <>
      <div className="panel-header">
        <h2>Polygons</h2>
        <Button variant="outline" width="auto" isLoading={isLoading} onClick={onReload}>Refresh</Button>
      </div>

      <div className="polygon-search">
        <SearchInput onSearch={setQuery} placeholder="Search by name, 3 letters or more" width="100%" />
      </div>

      <div className="polygon-list">
        {!polygons && <p className="rule-hint">Reading polygons from FlightHub...</p>}
        {polygons && (
          <>
            {prefix.trim() && (
              <p className="rule-hint">Only names that start with "{prefix.trim()}". Change it in the Rules tab.</p>
            )}
            <Source title="Annotations" source={polygons.annotations} {...{ filter, selectedId, onSelect }} />
            <Source title="Flight areas" source={polygons.flightAreas} {...{ filter, selectedId, onSelect }} />
          </>
        )}
      </div>

      <div className="shape-options">
        Show
        <label>
          <input
            type="checkbox"
            checked={shapes.polygons}
            onChange={event => onShapesChange({ ...shapes, polygons: event.target.checked })}
          />
          Polygons
        </label>
        <label>
          <input
            type="checkbox"
            checked={shapes.circles}
            onChange={event => onShapesChange({ ...shapes, circles: event.target.checked })}
          />
          Circles
        </label>
      </div>
    </>
  );
}

interface SourceProps {
  title: string;
  source: PolygonSource | null;
  filter: PolygonFilter;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function Source({ title, source, filter, selectedId, onSelect }: SourceProps) {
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

  const all = listPolygons(source.root);
  const total = all.length;
  const isEveryShapeHidden = !all.some(polygon => isShapeShown(polygon, filter.shapes));
  const visible = filterPolygons(source.root, filter);
  const visibleCount = listPolygons(visible).length;

  return (
    <section>
      <h3>
        {title}
        <span className="tree-meta">{visibleCount === total ? total : `${visibleCount} of ${total}`}</span>
      </h3>
      {total === 0 && <p className="rule-hint">No polygons here. If there should be, check that you are logged in to FlightHub.</p>}
      {total > 0 && visibleCount === 0 && (
        <p className="rule-hint">
          {isEveryShapeHidden && 'All hidden by the options at the bottom.'}
          {!isEveryShapeHidden && (filter.search ? 'Nothing found.' : 'None of the names start that way.')}
        </p>
      )}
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
