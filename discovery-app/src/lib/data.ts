export type Client = {
  id: number;
  name: string;
  onlineName: string;
  type: string;
  category: string;
  nature: string;
  model: string;
  city: string;
  area: string;
  address: string;
  country: string;
  deployed: string[];
  products: string;
  recommended: string[];
  status: string;
  online: string;
  rating: number | null;
  lat: number;
  lng: number;
  geo: "exact" | "street" | "area" | "city" | "default";
};

export type Meta = {
  count: number;
  recommend: Record<string, string[]>;
  types: string[];
  software: string[];
  cities: string[];
  areas: string[];
  cityCenters: Record<string, [number, number]>;
  areaCenters: Record<string, [number, number]>;
};

export type Dataset = { meta: Meta; clients: Client[] };

export type Prospect = {
  firm: string;
  contact: string;
  phone: string;
  location: string;
  address: string; // shop / street address as typed
  point: [number, number] | null; // exact GPS position, if the customer shared it
  type: string;
  model: string;
  software: string; // manual choice; "" = use the suggestion only
};

export const MODELS = ["Single Outlet", "Chain", "Wholesale", "Hybrid"];

export type Place = { label: string; kind: "point" | "area" | "city"; center: [number, number]; radiusKm: number; city?: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Turn whatever the consultant typed ("gulgasht", "DG Khan", "Multan Cantt") into a map centre. */
export function resolvePlace(input: string, meta: Meta): Place | null {
  const q = norm(input);
  if (!q) return null;
  const alias: Record<string, string> = { "dg khan": "Dera Ghazi Khan", "d g khan": "Dera Ghazi Khan", "rykhan": "Rahim Yar Khan",
    "ryk": "Rahim Yar Khan", "di khan": "Dera Ismail Khan", "isb": "Islamabad", "lhr": "Lahore", "khi": "Karachi",
    "bwp": "Bahawalpur", "cantt": "Cantt / Saddar", "saddar": "Cantt / Saddar", "dha": "DHA Multan" };
  const target = alias[q] ?? input;
  const t = norm(target);
  const city = (name: string, c: [number, number]): Place => ({ label: name, kind: "city", center: c, radiusKm: name === "Multan" ? 15 : 25 });
  for (const [name, c] of Object.entries(meta.cityCenters)) if (norm(name) === t) return city(name, c);
  const generic = new Set(["chowk", "model", "garden", "mall", "double", "royal", "southern", "northern", "industrial", "new"]);
  for (const [name, c] of Object.entries(meta.areaCenters)) {
    const n = norm(name);
    const first = n.split(" ")[0];
    if (n === t || (t.length >= 3 && n.startsWith(t)) || t.includes(n) || (first.length >= 5 && !generic.has(first) && t.split(" ").includes(first))) {
      return { label: `${name}, Multan`, kind: "area", center: c, radiusKm: 3 };
    }
  }
  for (const [name, c] of Object.entries(meta.cityCenters)) {
    const n = norm(name);
    if ((t.length >= 3 && n.startsWith(t)) || t.startsWith(n + " ") || t.endsWith(" " + n)) return city(name, c);
  }
  return null;
}

/** A GPS point: 3 km circle, assigned to the nearest town we know (within 40 km). */
export function pointPlace(pt: [number, number], meta: Meta): Place {
  let city = "", best = 40;
  for (const [name, c] of Object.entries(meta.cityCenters)) {
    const d = distanceKm(pt, c);
    if (d < best) { best = d; city = name; }
  }
  return { label: "Your location", kind: "point", center: pt, radiusKm: 3, city };
}

export function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function suggestedSoftware(type: string, meta: Meta): string[] {
  if (!type) return [];
  return meta.recommend[type] ?? meta.recommend["Other"] ?? [];
}

export function findExisting(firm: string, clients: Client[]): Client | null {
  const q = norm(firm);
  if (q.length < 4) return null;
  return (
    clients.find((c) => norm(c.name) === q || norm(c.onlineName) === q) ??
    clients.find((c) => q.length >= 6 && (norm(c.name).startsWith(q) || norm(c.onlineName).startsWith(q))) ??
    null
  );
}

export type Result = {
  matches: Client[];
  nearby: (Client & { km: number })[];
  closest: (Client & { km: number })[]; // nearest matching clients we can place reliably, for "visit them" proof
  place: Place | null;
  cityName: string;
  cityCount: number;
  suggested: string[];
  adoption: { name: string; count: number }[];
  suggestedUsers: number;
  existing: Client | null;
  active: boolean;
};

export function compute(p: Prospect, data: Dataset): Result {
  const { clients, meta } = data;
  const matches = clients.filter(
    (c) =>
      (!p.type || c.type === p.type) &&
      (!p.model || c.model === p.model) &&
      (!p.software || c.deployed.includes(p.software)),
  );
  const typed = resolvePlace(p.location, meta);
  const place = p.point ? { ...pointPlace(p.point, meta), city: (typed?.kind === "area" ? "Multan" : typed?.label) || pointPlace(p.point, meta).city } : typed;
  // For a Multan area only count clients we actually placed in an area; city-level pins are
  // scattered around the centre and would falsely look "nearby".
  const nearby = place
    ? matches
        .filter((c) => place.kind === "city" || c.geo === "exact" || c.geo === "street" || c.geo === "area")
        .map((c) => ({ ...c, km: distanceKm(place.center, [c.lat, c.lng]) }))
        .filter((c) => c.km <= place.radiusKm)
        .sort((a, b) => a.km - b.km)
    : [];
  // closest references: prefer clients with a real location; city-level pins are only a rough guess
  const located = (c: Client) => c.geo === "exact" || c.geo === "street" || c.geo === "area";
  const closest = place
    ? matches
        .filter((c) => place.kind === "city" ? c.city === (place.city || place.label) : located(c))
        .map((c) => ({ ...c, km: distanceKm(place.center, [c.lat, c.lng]) }))
        .filter((c) => c.km <= 60)
        .sort((a, b) => (located(b) ? 1 : 0) - (located(a) ? 1 : 0) || a.km - b.km)
        .slice(0, 5)
    : [];
  const cityName = place ? place.city || (place.kind === "area" ? "Multan" : place.label) : "";
  const cityCount = place ? matches.filter((c) => c.city === cityName).length : 0;
  const suggested = p.software ? [p.software] : suggestedSoftware(p.type, meta);
  const tally = new Map<string, number>();
  matches.forEach((c) => c.deployed.forEach((s) => tally.set(s, (tally.get(s) ?? 0) + 1)));
  const adoption = Array.from(tally.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const suggestedUsers = matches.filter((c) => c.deployed.some((s) => suggested.includes(s))).length;
  return {
    matches,
    nearby,
    closest,
    place,
    cityName,
    cityCount,
    suggested,
    adoption,
    suggestedUsers,
    existing: findExisting(p.firm, clients),
    active: !!(p.type || p.model || p.software),
  };
}

/** Pakistani phone: keeps digits, returns "0300-1234567" style, and whether it looks valid. */
export function checkPhone(raw: string): { pretty: string; valid: boolean } {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0092")) d = "0" + d.slice(4);
  else if (d.startsWith("92") && (d.length === 11 || d.length === 12)) d = "0" + d.slice(2);
  const mobile = /^03\d{9}$/.test(d);
  const landline = /^0[1-9]\d{8,9}$/.test(d) && !d.startsWith("03");
  const pretty = mobile ? `${d.slice(0, 4)}-${d.slice(4)}` : landline ? `${d.slice(0, 3)}-${d.slice(3)}` : raw.trim();
  return { pretty, valid: mobile || landline };
}
