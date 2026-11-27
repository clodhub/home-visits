# Source mapping

Reference revision: `219d7dc979278f850fe0efd83c5e11eee26c3217` of `george-mcintyre/totalsculpt` (the totalsculpt.com web monorepo). Paths below are relative to that repository's root.

- `implementation/web/visits.ts` <-
  - `eligibility`: `web/apps/beauty-center/src/lib/home-visits.ts:20-45` (checkHomeVisitEligibility). The eligible treatment list becomes an argument (shop content); the 60-minute minimum and the 5-minute gap become the `minimumMinutes` and `gapMinutes` settings.
  - `distanceKm`: `web/apps/beauty-center/src/lib/home-visits.ts:57-74` (haversineDistanceKm), the same formula; the results equal the source's own function on ten invented points (tested).
  - `quote`: `web/apps/beauty-center/src/app/api/reserve/route.ts:124-163` (the distance check, the buffer and the callout fee), `web/apps/beauty-center/src/lib/home-visits.ts:10-18` (radius, fee and buffer). The shop's point becomes an argument; the 25 km, the fee of 50 euros and the 30 minutes become `radiusKm`, `calloutFee` (minor units) and `travelMinutes`; the refusal becomes `OUTSIDE_AREA` with the distance.
  - `parseAddress`: `web/apps/beauty-center/src/app/api/reserve/route.ts:124-162` (the address object and its numeric point) and `web/apps/beauty-center/src/app/[locale]/reserve/page.tsx:171-177` (street, city and postal code required). The server requires the street, city and postal code, trims the texts, limits their lengths and checks the point is on the map; `specialInstructions` becomes `notes`.
  - `geocodeQuery`, `geocode`: `web/apps/beauty-center/src/app/[locale]/reserve/page.tsx:535-577` (the Nominatim search of street, city and postal code, the first result, a failure message for every error). Generalised: the service address and the User-Agent are arguments the developer chooses; requests to one service start at least a second apart in the process and answers are reused, as the service's usage policy asks (https://operations.osmfoundation.org/policies/nominatim/); `fetch` is injected; failures give null.
  - Left behind: the shop's point and treatment list (`home-visits.ts:1-8,17-18`, shop content), the map (`web/apps/beauty-center/src/components/home-visit-map.tsx`, the application's, with its OpenStreetMap attribution), the page state and messages, and the basket duration (`home-visits.ts:47-55`, basket).
- `implementation/web/settings.ts`: new; the settings template clod renders at install.
- `implementation/web/index.ts`, `implementation/server/index.ts`: new; the entry modules (the server one re-exports the web one).
- `tests/fixtures/source-distances.ts`: generated; the results of the source's own haversineDistanceKm for invented points around an invented studio in Madrid, run on a copy of `home-visits.ts:57-74` outside the package.
- `tests/web.test.ts`, `tests/render.ts`, `examples/consumer.ts`: new (`tests/render.ts` from memory-records). The tests reach no network: `geocode` runs against a fetch double.
