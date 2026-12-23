import { PolygonList } from '@/components/annotationmanager/PolygonList';
import { useDronePolygons } from '@/hooks/useDronePolygons';
import { listPolygons } from '@/utils/dronePolygons';
import { useMemo, useState } from 'react';

interface FilterTabProps {
  orgId: string;
  projectId: string;
  sourceTabId: number;
  polygonPrefix: string;
}

export function FilterTab({ orgId, projectId, sourceTabId, polygonPrefix }: FilterTabProps) {
  const { polygons, isLoading, reload } = useDronePolygons(orgId, projectId, sourceTabId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Looked up again after each refresh, so a polygon deleted in FlightHub is dropped
  const selected = useMemo(() => {
    const roots = [polygons?.annotations?.root, polygons?.flightAreas?.root];
    return roots.flatMap(root => (root ? listPolygons(root) : [])).find(polygon => polygon.id === selectedId);
  }, [polygons, selectedId]);

  return (
    <div className="filter-tab">
      <section className="polygon-panel">
        <PolygonList
          polygons={polygons}
          isLoading={isLoading}
          onReload={reload}
          prefix={polygonPrefix}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </section>

      <section className="tab-placeholder">
        {selected ? `Selected: ${selected.name}.` : 'Pick the polygon of a drone.'} Its points will show here. Coming soon.
      </section>
    </div>
  );
}
