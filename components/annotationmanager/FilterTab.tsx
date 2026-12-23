import { PointDetails } from '@/components/annotationmanager/PointDetails';
import { MapFocus, PointsMap } from '@/components/annotationmanager/PointsMap';
import { PolygonList } from '@/components/annotationmanager/PolygonList';
import { ResultList } from '@/components/annotationmanager/ResultList';
import { useDronePolygons } from '@/hooks/useDronePolygons';
import { useShownShapes } from '@/hooks/useShownShapes';
import { evaluateRules, findMatch } from '@/utils/annotationRules';
import { downloadText } from '@/utils/download';
import { findGroupsInside, isShapeShown, listPolygons } from '@/utils/dronePolygons';
import { AnnotationRuleSet, KmzPoint } from '@/utils/interfaces';
import { buildKmlFileName, buildPointsKml } from '@/utils/kmlExport';
import { useCallback, useMemo, useState } from 'react';

interface FilterTabProps {
  orgId: string;
  projectId: string;
  sourceTabId: number;
  // Null when no file is loaded
  groups: KmzPoint[][] | null;
  // Null when the stored rules can't be read
  ruleSet: AnnotationRuleSet | null;
}

export function FilterTab({ orgId, projectId, sourceTabId, groups, ruleSet }: FilterTabProps) {
  const { polygons, isLoading, reload } = useDronePolygons(orgId, projectId, sourceTabId);
  const { shapes, saveShapes } = useShownShapes();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);

  // Disabled rules are not shown here at all
  const rules = useMemo(() => ruleSet?.rules.filter(rule => rule.enabled) ?? [], [ruleSet]);

  // Looked up again after each refresh, so a polygon deleted in FlightHub is dropped.
  // One whose shape is hidden is dropped too.
  const selected = useMemo(() => {
    const roots = [polygons?.annotations?.root, polygons?.flightAreas?.root];
    return roots
      .flatMap(root => (root ? listPolygons(root) : []))
      .find(polygon => polygon.id === selectedId && isShapeShown(polygon, shapes));
  }, [polygons, selectedId, shapes]);

  const groupsInside = useMemo(
    () => (groups && selected ? findGroupsInside(groups, selected) : null),
    [groups, selected]
  );
  const evaluation = useMemo(
    () => (groupsInside && rules.length > 0 ? evaluateRules(groupsInside, rules) : null),
    [groupsInside, rules]
  );

  // Looked up again when the rules change, because they may no longer keep it
  const selectedPoint = useMemo(
    () => (evaluation && focus ? findMatch(evaluation, focus.point) : null),
    [evaluation, focus]
  );

  const selectPolygon = (id: string) => {
    setSelectedId(id);
    setFocus(null);
  };

  // Stable, because the map draws all its points again when this changes
  const selectPoint = useCallback((point: KmzPoint) => setFocus({ point, zoomIn: false }), []);

  const exportKml = () => {
    if (!selected || !evaluation) return;
    downloadText(
      buildPointsKml(selected.name, rules, evaluation),
      buildKmlFileName(selected.name, new Date()),
      'application/vnd.google-earth.kml+xml'
    );
  };

  return (
    <div className="filter-tab">
      <section className="polygon-panel">
        <PolygonList
          polygons={polygons}
          isLoading={isLoading}
          onReload={reload}
          prefix={ruleSet?.polygonPrefix ?? ''}
          shapes={shapes}
          onShapesChange={saveShapes}
          selectedId={selectedId}
          onSelect={selectPolygon}
        />
      </section>

      {!selected && <section className="tab-placeholder">Pick the polygon of a drone to see the points inside it.</section>}

      {selected && (
        <>
          <section className="result-panel">
            {evaluation ? (
              <ResultList
                polygonName={selected.name}
                rules={rules}
                evaluation={evaluation}
                onFocus={point => setFocus({ point, zoomIn: true })}
                onExport={exportKml}
              />
            ) : (
              <p className="tab-placeholder">
                {groups ? 'Add or enable at least one rule in the Rules tab.' : 'Load the KMZ in the Rules tab to see its points here.'}
              </p>
            )}
          </section>
          <section className="map-panel">
            <PointsMap
              polygon={selected}
              rules={rules}
              evaluation={evaluation}
              selected={selectedPoint}
              focus={focus}
              onSelect={selectPoint}
            />
          </section>
          <section className="details-panel">
            {evaluation && selectedPoint ? (
              <PointDetails selected={selectedPoint} rules={rules} />
            ) : (
              <p className="tab-placeholder">Click a point on the map or in the list to see its information.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
