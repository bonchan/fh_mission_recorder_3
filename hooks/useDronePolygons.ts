import { useMessage } from '@/hooks/useMessage';
import { findAnnotationPolygons, findFlightAreaPolygons, PolygonSource } from '@/utils/dronePolygons';
import { createLogger } from '@/utils/logger';
import { useEffect, useState } from 'react';

const log = createLogger('useDronePolygons');

// A failed FlightHub call may never get a reply (see TECH_DEBT.md)
const TIMEOUT_MS = 30_000;

export interface LoadedPolygons {
  // Null when it could not be read
  annotations: PolygonSource | null;
  flightAreas: PolygonSource | null;
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('FlightHub did not answer in time')), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Polygons read fresh from FlightHub each time the page opens. Never stored. */
export function useDronePolygons(orgId: string, projectId: string, sourceTabId: number) {
  const { getAnnotationGroups, getFlightAreas } = useMessage(orgId, projectId);
  const [polygons, setPolygons] = useState<LoadedPolygons | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const reload = async () => {
    setIsLoading(true);

    // Separately, so a failure in one doesn't hide the other
    const [annotations, flightAreas] = await Promise.all([
      withTimeout(getAnnotationGroups(sourceTabId)).then(findAnnotationPolygons).catch(err => {
        log.error('Failed to read the annotation polygons', err);
        return null;
      }),
      withTimeout(getFlightAreas(sourceTabId)).then(findFlightAreaPolygons).catch(err => {
        log.error('Failed to read the flight areas', err);
        return null;
      }),
    ]);

    setPolygons({ annotations, flightAreas });
    setIsLoading(false);
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  return { polygons, isLoading, reload };
}
