import { ShownShapes } from '@/utils/interfaces';
import { useState } from 'react';

const STORAGE_KEY = 'annotationManagerShapes';

const DEFAULT_SHAPES: ShownShapes = { polygons: true, circles: false };

function readShapes(): ShownShapes {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return {
      polygons: typeof stored?.polygons === 'boolean' ? stored.polygons : DEFAULT_SHAPES.polygons,
      circles: typeof stored?.circles === 'boolean' ? stored.circles : DEFAULT_SHAPES.circles,
    };
  } catch {
    return DEFAULT_SHAPES;
  }
}

/** Which shapes the polygon list shows. Remembered in this browser. */
export function useShownShapes() {
  const [shapes, setShapes] = useState(readShapes);

  const saveShapes = (next: ShownShapes) => {
    setShapes(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  return { shapes, saveShapes };
}
