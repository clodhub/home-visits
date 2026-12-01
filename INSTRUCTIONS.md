# Home visits instructions

## For the agent
Select this component for the home-visits slot when the shop offers visits at its customers' homes. Set `radiusKm` and `calloutFee` from the recipe's answers and leave the other settings at their defaults unless the owner gives other times. Do not choose a geocoding service for the owner: tell the developer that `geocode` needs one, point them to the Nominatim usage policy (https://operations.osmfoundation.org/policies/nominatim/) and its limits (one request a second for the whole site, a User-Agent naming the site, attribution, no use built into agent-built applications without their own decision), and record the endpoint they choose in the application's configuration.

- Select package `pkg:clod/com.clodhub/home-visits` version `0.2.0`.
- Settings to configure:
  - `radiusKm` (integer; optional; default `25`)
  - `calloutFee` (integer; optional; default `5000`)
  - `travelMinutes` (integer; optional; default `30`)
  - `minimumMinutes` (integer; optional; default `60`)
  - `gapMinutes` (integer; optional; default `5`)
- Connect the provided `home-visits` (com.clodhub/home-visits 1.1.0) to the reservations component (its optional `home-visits` port); the booking page uses the same module.
- The component needs no account; a geocoding service the developer chooses may need its own, with its key kept in the application's environment.

## For the developer
Choose the geocoding service yourself and keep its address in configuration, for example an environment variable `GEOCODE_ENDPOINT`, so it can be switched without a release. If you choose the public OpenStreetMap service, read its usage policy (https://operations.osmfoundation.org/policies/nominatim/) first: send lookups through your own server route so one process keeps the whole site to one request a second, call `geocode` only when the customer has finished typing the address (never as autocomplete), pass a `userAgent` naming your site, and show `© OpenStreetMap contributors` with a link to https://www.openstreetmap.org/copyright beside the map. Mention in the privacy notice that the address the customer types is sent to that service. Keep the shop's point and the list of items offered at home with the shop's content.

## How to check
From the component directory:

- `node --test tests/web.test.ts` (web, required-local; tools: node 26.5)
- `python3 -m clod review <digest> --store STORE --policy POLICY --trusted --allow-network` runs the packaged checks.
