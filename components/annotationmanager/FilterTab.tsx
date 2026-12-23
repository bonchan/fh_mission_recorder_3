import { PointsMap } from '@/components/annotationmanager/PointsMap';
import { PolygonList } from '@/components/annotationmanager/PolygonList';
import { ResultList } from '@/components/annotationmanager/ResultList';
import { useDronePolygons } from '@/hooks/useDronePolygons';
import { evaluateRules } from '@/utils/annotationRules';
import { findGroupsInside, listPolygons } from '@/utils/dronePolygons';
import { AnnotationRuleSet, KmzPoint } from '@/utils/interfaces';
import { useMemo, useState } from 'react';

interface FilterTabProps {
  orgId: string;
  projectId: string;
  sourceTabId: number;
  // Null when no file is loaded
  groups: KmzPoint[][] | null;
  // Null when the stored rules can't be read
  ruleSet: AnnotationRuleSet | null;
}

const NO_RULES: AnnotationRuleSet['rules'] = [];

export function FilterTab({ orgId, projectId, sourceTabId, groups, ruleSet }: FilterTabProps) {
  const { polygons, isLoading, reload } = useDronePolygons(orgId, projectId, sourceTabId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focused, setFocused] = useState<{ point: KmzPoint } | null>(null);

  const rules = ruleSet?.rules ?? NO_RULES;

  // Looked up again after each refresh, so a polygon deleted in FlightHub is dropped
  const selected = useMemo(() => {
    const roots = [polygons?.annotations?.root, polygons?.flightAreas?.root];
    return roots.flatMap(root => (root ? listPolygons(root) : [])).find(polygon => polygon.id === selectedId);
  }, [polygons, selectedId]);

  const groupsInside = useMemo(
    () => (groups && selected ? findGroupsInside(groups, selected) : null),
    [groups, selected]
  );
  const evaluation = useMemo(
    () => (groupsInside && rules.length > 0 ? evaluateRules(groupsInside, rules) : null),
    [groupsInside, rules]
  );

  const selectPolygon = (id: string) => {
    setSelectedId(id);
    setFocused(null);
  };

  return (
    <div className="filter-tab">
      <section className="polygon-panel">
        <PolygonList
          polygons={polygons}
          isLoading={isLoading}
          onReload={reload}
          prefix={ruleSet?.polygonPrefix ?? ''}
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
                onFocus={point => setFocused({ point })}
              />
            ) : (
              <p className="tab-placeholder">
                {groups ? 'Add at least one rule in the Rules tab.' : 'Load the KMZ in the Rules tab to see its points here.'}
              </p>
            )}
          </section>
          <section className="map-panel">
            <PointsMap polygon={selected} rules={rules} evaluation={evaluation} focused={evaluation && focused} />
          </section>
        </>
      )}
    </div>
  );
}
