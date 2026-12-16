# Visit locations

The web and server entry modules provide address parsing, geocoding and great-circle distance in kilometres.

The application selects a Nominatim-compatible search service and supplies its address and identifying request header. Requests are spaced per service in one process; this is not a distributed rate limit.

The recipe owns service eligibility, travel allowances, service areas and prices. A straight-line distance is not a road route or a travel-time estimate.
