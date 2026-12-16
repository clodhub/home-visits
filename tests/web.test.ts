import assert from "node:assert/strict";
import test from "node:test";
import * as web from "../implementation/web/index.ts";
import * as server from "../implementation/server/index.ts";
import {
  GEOCODE_SPACING_MS, distanceKm, geocode, geocodeQuery, parseAddress,
} from "../implementation/web/index.ts";
import { distances, oneDegreeAtEquator, shop } from "./fixtures/source-distances.ts";
import { importRendered, placeholders } from "./render.ts";

const template = new URL("../implementation/web/settings.ts", import.meta.url);
const AGENT = "Example Shop bookings (https://example.com)";
const address = { street: "Calle Mayor 1", city: "Madrid", postalCode: "28013" };

type Call = { url: string; headers: Record<string, string>; at: number };
// A stand-in for fetch that answers from a list and records each request; tests never reach the network.
function service(answers: Array<unknown | Error | { status: number }>, clock = { now: Date.parse("2026-03-02T10:00:00Z") }) {
  const calls: Call[] = [];
  const waits: number[] = [];
  const fetch = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, headers: init.headers, at: clock.now });
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) throw answer;
    if (typeof answer === "object" && answer !== null && "status" in answer) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => answer };
  };
  const now = () => new Date(clock.now);
  const wait = async (milliseconds: number) => {
    waits.push(milliseconds);
    clock.now += milliseconds;
  };
  return { calls, waits, clock, fetch, now, wait };
}

test("the web and server entry modules are the same", () => {
  assert.deepEqual(Object.keys(server).sort(), Object.keys(web).sort());
  for (const [name, value] of Object.entries(web)) assert.equal((server as Record<string, unknown>)[name], value, name);
});

test("distanceKm gives the source's haversine distances exactly (run by a copy of the source)", () => {
  for (const point of distances) assert.equal(distanceKm(shop, point), point.km, point.name);
  assert.equal(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }), oneDegreeAtEquator);
  assert.equal(distanceKm(distances[3], shop), distanceKm(shop, distances[3]));
  for (const bad of [{ lat: 91, lng: 0 }, { lat: 0, lng: -181 }, { lat: Number.NaN, lng: 0 }, { lat: "40", lng: 0 }, null]) {
    assert.throws(() => distanceKm(shop, bad as never), RangeError, JSON.stringify(bad));
  }
});

test("parseAddress takes street, city, postal code, optional notes and a map point", () => {
  const raw = { street: "  Calle Mayor 1 ", city: "Madrid", postalCode: "28013", notes: " Second floor ", lat: 40.4153, lng: -3.7089 };
  assert.deepEqual(parseAddress(raw), { street: "Calle Mayor 1", city: "Madrid", postalCode: "28013", notes: "Second floor", lat: 40.4153, lng: -3.7089 });
  assert.deepEqual(parseAddress({ ...raw, notes: undefined }), { street: "Calle Mayor 1", city: "Madrid", postalCode: "28013", notes: "", lat: 40.4153, lng: -3.7089 });
  assert.equal(parseAddress({ ...raw, specialInstructions: "Ring twice", notes: undefined })?.notes, "");
  for (const bad of [null, "Calle Mayor 1", [raw], { ...raw, street: " " }, { ...raw, city: undefined }, { ...raw, postalCode: 28013 }, { ...raw, lat: "40.4" },
    { ...raw, lng: undefined }, { ...raw, lat: 95 }, { ...raw, lng: Number.POSITIVE_INFINITY }, { ...raw, street: "x".repeat(201) }, { ...raw, notes: "x".repeat(1001) }]) {
    assert.equal(parseAddress(bad), null, JSON.stringify(bad));
  }
});

test("geocodeQuery joins street, city and postal code", () => {
  assert.equal(geocodeQuery(address), "Calle Mayor 1, Madrid, 28013");
  assert.equal(geocodeQuery({ street: " Calle Mayor 1 ", city: "", postalCode: "28013" }), "Calle Mayor 1, 28013");
  assert.equal(geocodeQuery({ street: "", city: "", postalCode: "" }), "");
});

test("geocode asks the service once with the application's User-Agent and reads the first result", async () => {
  const double = service([[{ lat: "40.4153949", lon: "-3.7069974", display_name: "Plaza Mayor" }]]);
  const options = { endpoint: "https://geocoder-1.example/search", userAgent: AGENT, fetch: double.fetch, now: double.now, wait: double.wait };
  assert.deepEqual(await geocode(address, options), { lat: 40.4153949, lng: -3.7069974 });
  assert.equal(double.calls.length, 1);
  assert.equal(double.calls[0].url, "https://geocoder-1.example/search?format=json&limit=1&q=Calle+Mayor+1%2C+Madrid%2C+28013");
  assert.deepEqual(new URL(double.calls[0].url).searchParams.get("q"), "Calle Mayor 1, Madrid, 28013");
  assert.deepEqual(double.calls[0].headers, { Accept: "application/json", "User-Agent": AGENT });
  // The same address is answered from the process's cache, without a second request.
  const again = await geocode({ ...address }, options);
  assert.deepEqual(again, { lat: 40.4153949, lng: -3.7069974 });
  assert.equal(double.calls.length, 1);
  again!.lat = 0;
  assert.deepEqual(await geocode(address, options), { lat: 40.4153949, lng: -3.7069974 });
});

test("geocode gives null when nothing is found or the service fails, and caches only real answers", async () => {
  const notFound = service([[]]);
  const base = { userAgent: AGENT, now: notFound.now, wait: notFound.wait };
  assert.equal(await geocode(address, { ...base, endpoint: "https://geocoder-2.example/search", fetch: notFound.fetch }), null);
  assert.equal(await geocode(address, { ...base, endpoint: "https://geocoder-2.example/search", fetch: notFound.fetch }), null);
  assert.equal(notFound.calls.length, 1);
  const failing = service([{ status: 503 }, new Error("offline"), { error: "bad" }, [{ lat: "north", lon: "-3.7" }], [{ lat: "100", lon: "0" }], [{ lat: "40.4", lon: "-3.7" }]]);
  const options = { endpoint: "https://geocoder-3.example/search", userAgent: AGENT, fetch: failing.fetch, now: failing.now, wait: failing.wait };
  for (let attempt = 0; attempt < 5; attempt++) assert.equal(await geocode(address, options), null, `attempt ${attempt}`);
  assert.deepEqual(await geocode(address, options), { lat: 40.4, lng: -3.7 });
  assert.equal(failing.calls.length, 6);
});

test("geocode starts requests to one service at least a second apart, as the Nominatim usage policy requires", async () => {
  const double = service([[{ lat: "40.4", lon: "-3.7" }]]);
  const options = { endpoint: "https://geocoder-4.example/search", userAgent: AGENT, fetch: double.fetch, now: double.now, wait: double.wait };
  const streets = ["Calle Uno 1", "Calle Dos 2", "Calle Tres 3"];
  const found = await Promise.all(streets.map((street) => geocode({ ...address, street }, options)));
  assert.deepEqual(found, streets.map(() => ({ lat: 40.4, lng: -3.7 })));
  assert.equal(GEOCODE_SPACING_MS, 1000);
  assert.deepEqual(double.waits, [1000, 1000]);
  assert.deepEqual(double.calls.map((call) => call.at - double.calls[0].at), [0, 1000, 2000]);
  // After more than a second without requests the next one starts at once.
  double.clock.now += 1500;
  await geocode({ ...address, street: "Calle Cuatro 4" }, options);
  assert.deepEqual(double.waits, [1000, 1000]);
  // Another service has its own spacing.
  const other = service([[{ lat: "40.4", lon: "-3.7" }]], double.clock);
  await geocode({ ...address, street: "Calle Cinco 5" }, { ...options, endpoint: "https://geocoder-5.example/search", fetch: other.fetch, wait: other.wait });
  assert.deepEqual(other.waits, []);
});

test("geocode needs a service address and a User-Agent naming the application, and sends nothing for an empty or cancelled lookup", async () => {
  const double = service([[{ lat: "40.4", lon: "-3.7" }]]);
  const base = { endpoint: "https://geocoder-6.example/search", userAgent: AGENT, fetch: double.fetch, now: double.now, wait: double.wait };
  await assert.rejects(geocode(address, { ...base, endpoint: undefined as unknown as string }), RangeError);
  await assert.rejects(geocode(address, { ...base, endpoint: "ftp://geocoder.example/search" }), RangeError);
  await assert.rejects(geocode(address, { ...base, endpoint: "geocoder.example/search" }), RangeError);
  for (const userAgent of [undefined, "", "   ", "Tienda \u00f1", "x".repeat(257)]) {
    await assert.rejects(geocode(address, { ...base, userAgent: userAgent as string }), RangeError, String(userAgent));
  }
  await assert.rejects(geocode(address, undefined as never), RangeError);
  assert.equal(await geocode({ street: "", city: " ", postalCode: "" }, base), null);
  const cancelled = new AbortController();
  cancelled.abort();
  assert.equal(await geocode(address, { ...base, signal: cancelled.signal }), null);
  assert.equal(double.calls.length, 0);
  // A service address may carry its own parameters, such as a key.
  assert.deepEqual(await geocode(address, { ...base, endpoint: "https://geocoder-7.example/v1/search?key=example" }), { lat: 40.4, lng: -3.7 });
  assert.equal(double.calls[0].url, "https://geocoder-7.example/v1/search?key=example&format=json&limit=1&q=Calle+Mayor+1%2C+Madrid%2C+28013");
});
