# Home visits component

## Purpose and facilities
A shop that also works at its customers' homes offers some items there, within a distance of the shop, for a callout fee, with travel time before and after. This component answers the booking page's questions: whether the basket qualifies (every item offered at home, at least `minimumMinutes` with `gapMinutes` between items: `eligible`, `duration_shortfall` or `ineligible`), how far the address is and what the visit costs (`quote`: the fee and the travel time, or `OUTSIDE_AREA` beyond `radiusKm`), whether a booking request carries a usable home address (`parseAddress`), and where an address is on the map (`geocode`, through a service with Nominatim's search API).

Facilities: `home-visits` (Basket eligibility, distance, service area quote, home address checks and geocoding through a Nominatim search service).

## User inputs
`radiusKm` (25), `calloutFee` in minor units (5000), `travelMinutes` before and after a visit (30), `minimumMinutes` for a basket done at home (60) and `gapMinutes` between its items (5). The shop's own point and the items it offers at home are shop content the application passes. The geocoding service's address (`endpoint`) and the application's User-Agent are arguments of `geocode`, with no default: see Integration.

- `radiusKm` (integer; optional; default `25`)
- `calloutFee` (integer; optional; default `5000`)
- `travelMinutes` (integer; optional; default `30`)
- `minimumMinutes` (integer; optional; default `60`)
- `gapMinutes` (integer; optional; default `5`)

## Artefacts and dependencies
`component.json` maps every `implementation/` source into `components/home-visits/`:

- `implementation/server/index.ts` -> `components/home-visits/server/index.ts`
- `implementation/web/index.ts` -> `components/home-visits/web/index.ts`
- `implementation/web/settings.ts` -> `components/home-visits/web/settings.ts`
- `implementation/web/visits.ts` -> `components/home-visits/web/visits.ts`

Dependencies: none.
`tools.lock.json` pins verification tools: node 26.5. Licence: `Apache-2.0` (`LICENCE`, `NOTICE`).

## Provided interfaces
- `interfaces/home-visits.json` defines `home-visits` (com.clodhub/home-visits) version 1.1.0.

## Required interfaces
None.

## Integration
Pure functions on the web and the server (`web/index.ts`, `server/index.ts`). The booking page checks `eligibility` to offer a home visit, calls `geocode` when the customer has entered street, city and postal code, lets the customer move the pin on the map, and shows `quote(base, point, settings)`; the reservations component checks the request again on the server with `parseAddress` and `quote` and uses `travelMinutes` as the buffer and the travel time of the booking (appointment-slots). `geocode` sends only the street, city and postal code to the `endpoint` the developer chooses, with the application's `userAgent`; requests to one service start at least a second apart in the process and answers are reused for the same address. The public OpenStreetMap Nominatim service (`https://nominatim.openstreetmap.org/search`) is a possible endpoint only by the developer's own decision under its usage policy (https://operations.osmfoundation.org/policies/nominatim/): at most one request a second for the whole site (route lookups through the shop's server so one process spaces them), a User-Agent or Referer naming the site, the OpenStreetMap attribution shown beside the results (`© OpenStreetMap contributors`, linking https://www.openstreetmap.org/copyright), no autocomplete, a way to switch the service without a new release (keep `endpoint` in configuration), and its rule that the public service is not built into no-code, low-code or agent-built applications as a generic geocoding service.

## Visual definition and connected examples
`visual/definition.json` maps its ports to the provided and required interfaces. `visual/examples/connected.json` connects the component to an illustrative application consumer. Both image formats and a text description are retained under `visual/output/`.

## Infrastructure
No account. Geocoding needs a service with Nominatim's search API, chosen by the developer: the shop's own Nominatim, a provider that offers that API, or the public OpenStreetMap service under its usage policy.

## Verification
`tests/web.test.ts` checks the settings template, eligibility with gaps and shortfalls, distances equal to the source's own haversine function run on ten points, quotes on both sides of the radius and at it, home addresses, the search text, and `geocode` through a fetch double only: the request address and headers, the first result, the cache, failures and empty answers as null, requests a second apart and per service, the required endpoint and User-Agent, cancelled and empty lookups, and the example. The class suite (`classes/home-visits-class/check.mjs`) checks the same contract against any implementation, also without the network.

- `node --test tests/web.test.ts` (web, required-local; tools: node 26.5)

## Scenarios and presentation
Example Shop in Madrid offers its services at home within 25 km for 5000 and 30 minutes of travel each way. A customer books Example service 1 for 60 minutes at home: the page finds the address through the shop's own geocoding service, shows the distance and the fee, and the server refuses the request if the pin was moved outside the area (`OUTSIDE_AREA`). A Example service 2 is not offered at home, so the page does not offer a visit.

## Updates and removal
Patch updates replace the files only; the component keeps no data.
