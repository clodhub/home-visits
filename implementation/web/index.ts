// The entry module of home-visits: everything code outside the component may use.
export {
  DEFAULT_SETTINGS, GEOCODE_SPACING_MS, distanceKm, eligibility, geocode, geocodeQuery, installedSettings, parseAddress, quote,
  settingsFrom,
} from "./visits.ts";
export type { Eligibility, GeocodeOptions, HomeAddress, HomeVisitSettings, Point, Quote } from "./visits.ts";
