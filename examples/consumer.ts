import { distanceKm, geocode, type Point, type GeocodeOptions } from '../implementation/server/index.ts';

export async function locateVisit(base: Point, address: { street: string; city: string; postalCode: string }, options: GeocodeOptions) {
  const point = await geocode(address, options);
  return point === null ? null : { point, distanceKm: distanceKm(base, point) };
}
