import { rawSettings } from "./settings.ts";

export type Point = { lat: number; lng: number };
export type HomeAddress = { street: string; city: string; postalCode: string; notes: string; lat: number; lng: number };
export type Eligibility = { status: "eligible" } | { status: "duration_shortfall"; totalMinutes: number } | { status: "ineligible" };
export type Quote = { ok: true; distanceKm: number; calloutFee: number; travelMinutes: number } | { ok: false; code: "OUTSIDE_AREA"; distanceKm: number };
export type HomeVisitSettings = { radiusKm: number; calloutFee: number; travelMinutes: number; minimumMinutes: number; gapMinutes: number };

const EARTH_RADIUS_KM = 6371;
const LIMITS = { street: 200, city: 100, postalCode: 20, notes: 1000 };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const validPoint = (lat: unknown, lng: unknown): boolean =>
  typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

function whole(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new RangeError(`${name} is a whole number, at least 0`);
  return value;
}

/**
 * Whether the basket can be done at the customer's home: every line is an item the shop offers at home, and the lines
 * with the gaps between them last at least minimumMinutes.
 */
export function eligibility(lines: Array<{ itemSlug: string; minutes: number }>, eligibleSlugs: readonly string[], options: { minimumMinutes: number; gapMinutes: number }): Eligibility {
  const minimum = whole(options.minimumMinutes, "minimumMinutes");
  const gap = whole(options.gapMinutes, "gapMinutes");
  if (lines.length === 0) return { status: "ineligible" };
  if (!lines.every((line) => eligibleSlugs.includes(line.itemSlug))) return { status: "ineligible" };
  const totalMinutes = lines.reduce((sum, line) => sum + whole(line.minutes, "minutes"), 0) + gap * (lines.length - 1);
  if (totalMinutes < minimum) return { status: "duration_shortfall", totalMinutes };
  return { status: "eligible" };
}

/** The great-circle distance between two points in kilometres (haversine, mean Earth radius 6371 km). */
export function distanceKm(a: Point, b: Point): number {
  if (!validPoint(a?.lat, a?.lng) || !validPoint(b?.lat, b?.lng)) throw new RangeError("a point has a latitude from -90 to 90 and a longitude from -180 to 180");
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return EARTH_RADIUS_KM * (2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

/** What a visit to the point costs and takes: the callout fee and travel time, or OUTSIDE_AREA beyond the radius. */
export function quote(base: Point, point: Point, options: { radiusKm: number; calloutFee: number; travelMinutes: number }): Quote {
  if (typeof options.radiusKm !== "number" || !(options.radiusKm >= 0)) throw new RangeError("radiusKm is a number of kilometres, at least 0");
  const calloutFee = whole(options.calloutFee, "calloutFee");
  const travelMinutes = whole(options.travelMinutes, "travelMinutes");
  const distance = distanceKm(base, point);
  if (distance > options.radiusKm) return { ok: false, code: "OUTSIDE_AREA", distanceKm: distance };
  return { ok: true, distanceKm: distance, calloutFee, travelMinutes };
}

/** The home address of a booking request: street, city and postal code given, notes optional, and a point on the map. */
export function parseAddress(raw: unknown): HomeAddress | null {
  if (!isObject(raw)) return null;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const address = { street: text(raw.street), city: text(raw.city), postalCode: text(raw.postalCode), notes: text(raw.notes) };
  if (!address.street || !address.city || !address.postalCode) return null;
  if ((Object.keys(LIMITS) as Array<keyof typeof LIMITS>).some((key) => address[key].length > LIMITS[key])) return null;
  if (!validPoint(raw.lat, raw.lng)) return null;
  return { ...address, lat: raw.lat as number, lng: raw.lng as number };
}

/** The text to search for an address: street, city and postal code joined by commas. */
export function geocodeQuery(address: { street: string; city: string; postalCode: string }): string {
  return [address.street, address.city, address.postalCode].map((part) => (typeof part === "string" ? part.trim() : "")).filter(Boolean).join(", ");
}

/** Requests to one geocoding service start at least this far apart: the public Nominatim service allows one a second per application. */
export const GEOCODE_SPACING_MS = 1000;
const CACHE_SIZE = 100;

export type GeocodeOptions = {
  /** The search address of a service that answers Nominatim's search API, chosen by the application's developer. */
  endpoint: string;
  /** Names the application, such as "Example Studio bookings (https://example.com)". */
  userAgent: string;
  fetch?: (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
  signal?: AbortSignal;
  now?: () => Date;
  wait?: (milliseconds: number) => Promise<void>;
};

type Service = { last: number; queue: Promise<void>; cache: Map<string, Point | null> };
// One entry per service address in the process, so every caller shares the spacing and the cache.
const SERVICES = Symbol.for("clodhub.home-visits.geocode");

function service(key: string): Service {
  const host = globalThis as unknown as Record<symbol, Map<string, Service> | undefined>;
  const services = (host[SERVICES] ??= new Map());
  let found = services.get(key);
  if (!found) {
    found = { last: Number.NEGATIVE_INFINITY, queue: Promise.resolve(), cache: new Map() };
    services.set(key, found);
  }
  return found;
}

// Resolves when this request may start: GEOCODE_SPACING_MS after the previous request to the same service started.
function turn(entry: Service, now: () => number, wait: (milliseconds: number) => Promise<void>): Promise<void> {
  const mine = entry.queue.then(async () => {
    const gap = entry.last + GEOCODE_SPACING_MS - now();
    if (gap > 0) await wait(gap);
    entry.last = now();
  });
  entry.queue = mine.catch(() => undefined);
  return mine;
}

function remember(entry: Service, key: string, point: Point | null): void {
  entry.cache.set(key, point);
  if (entry.cache.size > CACHE_SIZE) entry.cache.delete(entry.cache.keys().next().value as string);
}

/**
 * The map point of an address from a service with Nominatim's search API, or null when nothing is found or the service
 * fails. Only the street, city and postal code are sent. Requests to one service start at least a second apart in the
 * process, carry the application's User-Agent, and an answer is reused for the same address.
 */
export async function geocode(address: { street: string; city: string; postalCode: string }, options: GeocodeOptions): Promise<Point | null> {
  const userAgent = options?.userAgent;
  if (typeof userAgent !== "string" || !/^[\x20-\x7E]{1,256}$/.test(userAgent) || userAgent.trim() === "") {
    throw new RangeError("userAgent names the application, such as \"Example Studio bookings (https://example.com)\"");
  }
  let url: URL;
  try {
    url = new URL(options.endpoint);
  } catch {
    throw new RangeError("endpoint is the http or https address of a Nominatim search service");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new RangeError("endpoint is the http or https address of a Nominatim search service");
  const query = geocodeQuery(address);
  if (!query) return null;
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  const entry = service(url.origin + url.pathname);
  if (entry.cache.has(url.href)) {
    const known = entry.cache.get(url.href) ?? null;
    return known && { ...known };
  }
  const send = options.fetch ?? ((target: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => globalThis.fetch(target, init));
  const now = options.now ?? (() => new Date());
  const wait = options.wait ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  try {
    if (options.signal?.aborted) return null;
    await turn(entry, () => now().getTime(), wait);
    if (options.signal?.aborted) return null;
    const response = await send(url.href, { headers: { Accept: "application/json", "User-Agent": userAgent }, signal: options.signal });
    if (!response.ok) return null;
    const found = await response.json();
    if (!Array.isArray(found)) return null;
    let point: Point | null = null;
    if (found.length > 0) {
      const lat = Number(isObject(found[0]) ? found[0].lat : undefined);
      const lng = Number(isObject(found[0]) ? found[0].lon : undefined);
      if (!validPoint(lat, lng)) return null;
      point = { lat, lng };
    }
    remember(entry, url.href, point);
    return point && { ...point };
  } catch {
    return null;
  }
}

export const DEFAULT_SETTINGS: HomeVisitSettings = { radiusKm: 25, calloutFee: 5000, travelMinutes: 30, minimumMinutes: 60, gapMinutes: 5 };

// A value still in its {{name}} form (the source, before installation renders it) takes the default.
const unrendered = (value: unknown) => typeof value === "string" && /^\{\{[A-Za-z][A-Za-z0-9_.-]*\}\}$/.test(value);

function setting(raw: Record<string, unknown>, name: keyof HomeVisitSettings, minimum: number, maximum: number): number {
  const given = raw[name];
  const value = given === undefined || unrendered(given) ? DEFAULT_SETTINGS[name] : typeof given === "string" && /^\d+$/.test(given) ? Number(given) : given;
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(`${name} is a whole number from ${minimum} to ${maximum}`);
  }
  return value;
}

/** Converts and checks raw settings (text as rendered, or numbers); throws RangeError for a value out of range. */
export function settingsFrom(raw: Partial<Record<keyof HomeVisitSettings, unknown>>): HomeVisitSettings {
  return {
    radiusKm: setting(raw, "radiusKm", 1, 1000),
    calloutFee: setting(raw, "calloutFee", 0, 10_000_000),
    travelMinutes: setting(raw, "travelMinutes", 0, 240),
    minimumMinutes: setting(raw, "minimumMinutes", 0, 1440),
    gapMinutes: setting(raw, "gapMinutes", 0, 120),
  };
}

export const installedSettings = (): HomeVisitSettings => settingsFrom(rawSettings);
