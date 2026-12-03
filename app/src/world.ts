import { feature } from 'topojson-client';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const topo = require('world-atlas/countries-110m.json');

type Ring = [number, number][];
export type Country = { name: string; polys: Ring[][]; bbox: [number, number, number, number]; path: string };

export const VIEW_W = 1000;
const LAT_TOP = 84;
const LAT_BOTTOM = -58;
export const VIEW_H = Math.round((VIEW_W * (LAT_TOP - LAT_BOTTOM)) / 360);
export const project = (lng: number, lat: number): [number, number] => [((lng + 180) / 360) * VIEW_W, ((LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM)) * VIEW_H];

let cache: Country[] | null = null;

// 110m Natural Earth countries, parsed once. Antarctica is cropped out of the picture.
export function countries(): Country[] {
  if (cache) return cache;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fc = feature(topo, topo.objects.countries) as any;
  cache = (fc.features as { properties: { name: string }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[])
    .filter((f) => f.properties.name !== 'Antarctica')
    .map((f) => {
      const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as Ring[][];
      let x0 = 180;
      let y0 = 90;
      let x1 = -180;
      let y1 = -90;
      let path = '';
      polys.forEach((poly) =>
        poly.forEach((ring) => {
          ring.forEach(([lng, lat], i) => {
            x0 = Math.min(x0, lng);
            x1 = Math.max(x1, lng);
            y0 = Math.min(y0, lat);
            y1 = Math.max(y1, lat);
            const [x, y] = project(lng, lat);
            path += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
          });
          path += 'Z';
        }),
      );
      return { name: f.properties.name, polys, bbox: [x0, y0, x1, y1] as [number, number, number, number], path };
    });
  return cache;
}

const inRing = (lng: number, lat: number, ring: Ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

// Which country a point is in. Coastal pins can land just outside the coarse outline, so fall back
// to the nearest country edge within about three degrees.
export function countryOf(lat: number, lng: number): string | null {
  const all = countries();
  for (const c of all) {
    const [x0, y0, x1, y1] = c.bbox;
    if (lng < x0 || lng > x1 || lat < y0 || lat > y1) continue;
    for (const poly of c.polys) if (inRing(lng, lat, poly[0]) && !poly.slice(1).some((h) => inRing(lng, lat, h))) return c.name;
  }
  let best: { name: string; d: number } | null = null;
  for (const c of all) {
    for (const poly of c.polys) {
      for (const [x, y] of poly[0]) {
        const d = Math.hypot((x - lng) * Math.cos((lat * Math.PI) / 180), y - lat);
        if (d < 3 && (!best || d < best.d)) best = { name: c.name, d };
      }
    }
  }
  return best?.name ?? null;
}
