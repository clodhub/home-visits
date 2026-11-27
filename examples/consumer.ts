import { eligibility, geocode, parseAddress, quote, type GeocodeOptions, type HomeVisitSettings, type Point } from "../implementation/web/index.ts";

// Example Studio offers its massages at home within 25 km of the studio, for a callout fee of 5000 and 30 minutes of
// travel each way. The studio's point and the items offered at home are shop content.
const studio: Point = { lat: 40.4168, lng: -3.7038 };
const atHome = ["relaxing-massage", "deep-tissue-massage"];
const settings: HomeVisitSettings = { radiusKm: 25, calloutFee: 5000, travelMinutes: 30, minimumMinutes: 60, gapMinutes: 5 };

// The geocoding service is the developer's choice, kept in configuration so it can be switched without a new release.
export async function homeVisitQuote(form: unknown, lines: Array<{ itemSlug: string; minutes: number }>, service: Pick<GeocodeOptions, "endpoint" | "fetch">) {
  const fit = eligibility(lines, atHome, settings);
  if (fit.status !== "eligible") return fit;
  const typed = typeof form === "object" && form !== null ? (form as Record<string, unknown>) : {};
  const found = await geocode({ street: String(typed.street ?? ""), city: String(typed.city ?? ""), postalCode: String(typed.postalCode ?? "") },
    { ...service, userAgent: "Example Studio bookings (https://example.com)" });
  if (!found) return { status: "address_not_found" as const };
  // The customer may move the pin on the map before booking; the server checks the address it receives again.
  const address = parseAddress({ ...typed, ...found });
  if (!address) return { status: "address_incomplete" as const };
  return { status: "quoted" as const, address, quote: quote(studio, address, settings) };
}
