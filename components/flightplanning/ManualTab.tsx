import React, { RefObject, useState } from 'react';
import { RoutesMap } from '@/components/flightplanning/RoutesMap';
import { FlightArea, HomePoint, MapView } from '@/utils/interfaces';
import { buildNfzObstacles, isEnabledNfz } from '@/utils/flightAreas';
import {
  GeneratedRoute,
  applyNfzAvoidanceToRoute,
  breakStopInRoute,
  countMembers,
  estimateFlightMinutes,
  isCluster,
  isRouteOverBudget,
  movePointToRoute,
  movePointWithinRoute,
  optimizeRoute,
  placePointAt,
  reverseRoute,
} from '@/utils/routeOptimizer';

// Where a dragged point would land: before the point currently at `index` in
// `routeId` (index === points.length means "append")
interface DropTarget {
  routeId: string;
  index: number;
}

interface ManualTabProps {
  routes: GeneratedRoute[];
  onRoutesChange: (routes: GeneratedRoute[]) => void;
  homePoint: HomePoint | null;
  isActive: boolean;
  viewRef: RefObject<MapView | null>;
  settings: AppSettings;
  flightAreas: FlightArea[];
}

export function ManualTab({ routes, onRoutesChange, homePoint, isActive, viewRef, settings, flightAreas }: ManualTabProps) {
  // Single-open accordion: opening a route closes the previous one, so the map
  // only ever emphasises one route at a time
  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(null);
  const config = {
    maxPoints: settings.maxPoints,
    maxDistanceMeters: settings.maxDistanceKm * 1000
  }

  const [draggedPointId, setDraggedPointId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  const toggleRoute = (routeId: string) => {
    setExpandedRouteId(prev => (prev === routeId ? null : routeId));
  };

  const endDrag = () => {
    setDraggedPointId(null);
    setDropTarget(null);
  };

  const handleDragStart = (e: React.DragEvent, pointId: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', pointId);
    // Drag the whole row, not just the grip
    const row = (e.currentTarget as HTMLElement).closest('li');
    if (row) e.dataTransfer.setDragImage(row, 12, row.clientHeight / 2);
    setDraggedPointId(pointId);
  };

  const handleDragOver = (e: React.DragEvent, target: DropTarget) => {
    if (!draggedPointId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget?.routeId !== target.routeId || dropTarget.index !== target.index) {
      setDropTarget(target);
    }
  };

  // Top half of a row drops before it, bottom half after it
  const handleRowDragOver = (e: React.DragEvent<HTMLLIElement>, routeId: string, index: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    handleDragOver(e, { routeId, index: after ? index + 1 : index });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (homePoint && draggedPointId && dropTarget) {
      onRoutesChange(placePointAt(routes, draggedPointId, dropTarget.routeId, dropTarget.index, homePoint));
    }
    endDrag();
  };

  const nfzCount = flightAreas.filter(isEnabledNfz).length;

  // Zones are buffered on demand rather than up front — the whole sweep is only
  // worth paying for on the one route being worked on
  const handleAvoidNfz = (routeId: string) => {
    if (!homePoint) return;
    onRoutesChange(applyNfzAvoidanceToRoute(routes, routeId, homePoint, buildNfzObstacles(flightAreas)));
  };

  if (routes.length === 0) {
    return (
      <div className="planning-split">
        <div className="planning-panel">
          <div className="optimization-controls">
            <h3 style={{ margin: '0 0 12px' }}>Manual Tinkering</h3>
            <p className="optimization-hint">
              No routes yet — generate them on the Flight Optimization tab first.
            </p>
          </div>
        </div>
        <div className="planning-map">
          <RoutesMap routes={routes} homePoint={homePoint} isActive={isActive} viewRef={viewRef} flightAreas={flightAreas} />
        </div>
      </div>
    );
  }

  return (
    <div className="planning-split">
      <div className="planning-panel">
        <div className="optimization-controls">
          <h3 style={{ margin: '0 0 12px' }}>Manual Tinkering</h3>
          <p className="optimization-hint">
            {homePoint
              ? 'Drag points (⠿) to reorder them or drop them on another route, or flip a route’s direction. Budgets are not enforced here.'
              : 'Set the start/end point on the Annotations map to edit routes.'}
          </p>
        </div>

        <div className="route-list">
          {routes.map(route => {
            const isExpanded = expandedRouteId === route.id;
            const overBudget = isRouteOverBudget(route, config);

            return (
              <div key={route.id} className="route-item">
                <div
                  className={`route-header-row${
                    dropTarget?.routeId === route.id && dropTarget.index === route.points.length && !isExpanded
                      ? ' drop-into'
                      : ''
                  }`}
                  // Dropping on the header appends — the way to reach a collapsed route
                  onDragOver={(e) => handleDragOver(e, { routeId: route.id, index: route.points.length })}
                  onDrop={handleDrop}
                >
                  <button className="route-header" onClick={() => toggleRoute(route.id)}>
                    <span className="route-swatch" style={{ background: route.color }} />
                    <span className="route-name">{route.name}</span>
                    <span className="route-meta">
                      {route.points.length} pts · {(route.totalDistanceMeters / 1000).toFixed(2)} km
                      · ~{Math.round(estimateFlightMinutes(route.totalDistanceMeters, countMembers(route.points)))} min
                      {overBudget && ' ⚠'}
                    </span>

                    <span className="route-chevron">{isExpanded ? '▾' : '▸'}</span>
                  </button>
                  <button
                    className="icon-button"
                    title="Re-optimize this route only"
                    disabled={!homePoint || route.points.length < 3}
                    onClick={() => homePoint && onRoutesChange(optimizeRoute(routes, route.id, homePoint))}
                  >
                    ⟳
                  </button>
                  <button
                    className="icon-button"
                    title="Route this one around the no-fly zones (segments between stops only)"
                    disabled={!homePoint || nfzCount === 0 || route.points.length < 2}
                    onClick={() => handleAvoidNfz(route.id)}
                  >
                    🛡
                  </button>
                  <button
                    className="icon-button"
                    title="Reverse direction"
                    disabled={!homePoint || route.points.length < 2}
                    onClick={() => homePoint && onRoutesChange(reverseRoute(routes, route.id, homePoint))}
                  >
                    ⇄
                  </button>
                </div>

                {isExpanded && (
                  <ol className="route-points editable">
                    {route.points.length === 0 && (
                      <li
                        className={`empty-route${dropTarget?.routeId === route.id ? ' drop-into' : ''}`}
                        onDragOver={(e) => handleDragOver(e, { routeId: route.id, index: 0 })}
                        onDrop={handleDrop}
                      >
                        Empty — move or drag points here from another route.
                      </li>
                    )}

                    {route.points.map((point, index) => {
                      const isDropBefore = dropTarget?.routeId === route.id && dropTarget.index === index;
                      const isDropAfter = dropTarget?.routeId === route.id
                        && dropTarget.index === route.points.length
                        && index === route.points.length - 1;
                      const rowClass = [
                        draggedPointId === point.id && 'dragging',
                        isDropBefore && 'drop-before',
                        isDropAfter && 'drop-after',
                      ].filter(Boolean).join(' ');

                      return (
                      <li
                        key={point.id}
                        className={rowClass || undefined}
                        onDragOver={(e) => handleRowDragOver(e, route.id, index)}
                        onDrop={handleDrop}
                      >
                        <span
                          className="drag-handle"
                          title="Drag to reorder or onto another route"
                          draggable={!!homePoint}
                          aria-disabled={!homePoint}
                          onDragStart={(e) => handleDragStart(e, point.id)}
                          onDragEnd={endDrag}
                        >
                          ⠿
                        </span>
                        <span className="point-index" style={{ color: route.color }}>{index + 1}</span>
                        <span className="point-name" title={isCluster(point) ? point.members.map(m => m.name).join(', ') : undefined}>
                          {route.blockedStopIds?.includes(point.id) && (
                            <span title="Inside a no-fly zone — unreachable">⛔ </span>
                          )}
                          {isCluster(point) ? `⬡ ${point.name}` : point.name}
                        </span>

                        <span className="point-controls">
                          {isCluster(point) && (
                            <button
                              className="icon-button"
                              title="Break this cluster apart"
                              disabled={!homePoint}
                              onClick={() => homePoint && onRoutesChange(
                                breakStopInRoute(routes, route.id, point.id, homePoint)
                              )}
                            >
                              ✕
                            </button>
                          )}
                          <button
                            className="icon-button"
                            title="Move earlier"
                            disabled={!homePoint || index === 0}
                            onClick={() => homePoint && onRoutesChange(
                              movePointWithinRoute(routes, route.id, point.id, -1, homePoint)
                            )}
                          >
                            ↑
                          </button>
                          <button
                            className="icon-button"
                            title="Move later"
                            disabled={!homePoint || index === route.points.length - 1}
                            onClick={() => homePoint && onRoutesChange(
                              movePointWithinRoute(routes, route.id, point.id, 1, homePoint)
                            )}
                          >
                            ↓
                          </button>
                          <select
                            className="route-select"
                            value=""
                            disabled={!homePoint || routes.length < 2}
                            onChange={(e) => {
                              if (!homePoint || !e.target.value) return;
                              onRoutesChange(movePointToRoute(routes, point.id, e.target.value, homePoint));
                            }}
                          >
                            <option value="">Move to…</option>
                            {routes
                              .filter(target => target.id !== route.id)
                              .map(target => (
                                <option key={target.id} value={target.id}>{target.name}</option>
                              ))}
                          </select>
                        </span>
                      </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="planning-map">
        <RoutesMap
          routes={routes}
          homePoint={homePoint}
          isActive={isActive}
          viewRef={viewRef}
          flightAreas={flightAreas}
          emphasisRouteId={expandedRouteId}
        />
      </div>
    </div>
  );
}
