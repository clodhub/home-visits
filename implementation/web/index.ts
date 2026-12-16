// The entry module of home-visits: everything code outside the component may use.
export { GEOCODE_SPACING_MS, distanceKm, geocode, geocodeQuery, parseAddress } from "./visits.ts";
export type { GeocodeOptions, HomeAddress, Point } from "./visits.ts";
