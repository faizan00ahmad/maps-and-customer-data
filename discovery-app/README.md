# Client Discovery

A sales-demo app: fill in a new prospect (name, city/area, business type, nature, software) and the map
flies to similar businesses that already run our software, with live social-proof numbers.

## Run
```
npm install
npm run data   # rebuilds public/data/clients.json from ../clients_updated_side_by_side.xlsx
npm run dev    # http://localhost:3000
```

## Data
`../build_discovery_data.py` reads `clients_updated_side_by_side.xlsx` (never modified) and writes:
- `../clients_discovery_dataset.xlsx` - a duplicate of the workbook with added columns: Deployed Software,
  Recommended Software, Business Model, Latitude, Longitude, Geo Precision, Multan Area, plus a "Software Map" sheet.
- `public/data/clients.json` - the static file the app loads.

Coordinates are approximate: Multan clients are placed by area keyword (Gulgasht, Cantt, Bosan Road, ...),
everyone else at their city centre with a small scatter. Map tiles: OpenStreetMap (no API key).

## Exact pins

Pin precision, best first: `exact` (Google Maps place), `street` (OpenStreetMap street or landmark),
`area` (Multan area keyword), `city` (scattered around the town centre), `default` (no location).

- `geocode_addresses.py` geocodes addresses with OpenStreetMap into `geocode_osm.json` (resumable).
- Google Maps pins are collected in the browser, then saved with `python save_pins.py rows.json` into `google_pins.jsonl`.
- `build_discovery_data.py` only accepts a pin that lies within 40 km of the client's town, and, for list results,
  whose Google name shares a real word with the client name. Rejected pins fall back to the area or city estimate.
- Re-run `npm run data` after either file grows.

## Brand

Logo and colours are from edusoftsolutions.com: `public/brand/logo-light.png` (wordmark recoloured for light
backgrounds) and `public/brand/mark.svg` (round "E" mark used for map pins and the favicon). Settings are in `src/lib/brand.ts`.

## Collecting customer details

The questionnaire is written for the customer to fill in themselves. On the Results step, **Send my details**
posts to `/api/leads`, which:

1. appends the submission to `../leads.jsonl` (the permanent log), then
2. adds it as a new row in `../Edusoft Leads.xlsx` (green header, filters, a "Follow-up status" column).
   Rows already in the workbook are never rewritten, so the team can type notes into it. If the file is open
   in Excel at that moment, the row is added on the next submission instead.
3. Optionally, also to a **Google Sheet**: follow the steps at the top of `google-sheet-apps-script.gs` and put the
   web-app URL in `.env.local` as `GOOGLE_SHEET_WEBHOOK` (see `.env.local.example`).

The Location step asks for the city or Multan area, the shop address, and (optionally) the customer's exact
GPS position via "Use my current location". With GPS, "nearby" means within 3 km of the shop.

The Results step shows, in order: Edusoft users overall, in the customer's business type, in their city, and in
their city with the same business type, then how many are within 3 km, a city-by-city list for their type, the
nearest clients by name, and the recommended product. All four numbers are saved with the lead.

A submission needs a business name and a valid Pakistani phone number (checked in the browser and on the server).

## Map and results

- **Pins:** green teardrop with the Edusoft mark = exact or street-level location; small dashed badge = approximate
  (area or city only); dark pulsing dot = the customer. Tap a pin for a card (business, type, Edusoft product,
  area, distance from the customer, how precise the location is). A legend sits at the bottom of the map.
- **Results step:** a one-line verdict (e.g. "330 pharmacies in Multan already run Edusoft"), the four counts behind it,
  the recommended product with three plain-language outcomes (`src/lib/outcomes.ts`, written from the module lists on
  edusoftsolutions.com — edit freely), the three nearest clients (numbered 1–3, matching numbered pins), a client
  testimonial from the Edusoft site where one fits the business type, and a city-by-city breakdown.

## Downloading leads

Open `/leads` (for example http://localhost:3000/leads), enter the team PIN, and the current `Edusoft Leads.xlsx` downloads.
The PIN is set by `LEADS_PIN` in `.env.local`, which is never committed. After five wrong tries, that address is locked out for 10 minutes.

## Deploying on Vercel

1. Vercel project > Settings > Build and Deployment > **Root Directory** = `discovery-app`.
2. Set up the Google Sheet with `google-sheet-apps-script.gs` (instructions at the top of that file).
3. Settings > Environment Variables: `LEADS_PIN`, `GOOGLE_SHEET_WEBHOOK`, `GOOGLE_SHEET_SECRET`. Then redeploy.

On Vercel the disk is not kept, so leads are saved only to the Google Sheet. If the Sheet cannot be reached,
the customer sees an error instead of the lead being lost silently. `/leads` builds the Excel from the Sheet.
The map needs `public/data/clients.json` in the repository, so keep the repository private.
