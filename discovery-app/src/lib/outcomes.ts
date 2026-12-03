// What a customer gets from each product, in plain words.
// Written from the module lists on each product page of edusoftsolutions.com (Dec 2026).
// Edit freely: these are shown on the Results screen under "What you get".
export const OUTCOMES: Record<string, string[]> = {
  "Pharmacy ERP": [
    "Bill faster: 17,000+ medicines are already loaded, searchable by generic name",
    "Stop losing stock to expiry with batch and expiry tracking",
    "See every branch, purchase and payment in one place",
  ],
  "Store Manager": [
    "Quick checkout with POS, discounts and membership cards",
    "Know what is on every shelf and in every godown",
    "Close daily sales and cash in minutes, for one store or many",
  ],
  BSRT: [
    "Barcode billing at the counter",
    "Stock by article, size and category, ideal for garments, shoes and fabric",
    "Payments, recovery and accounts built in",
  ],
  RMS: [
    "Table and KOT orders go straight to the right kitchen",
    "Recipe-based stock, so you see the real cost of every dish",
    "Home delivery, bookings and deals from one touch screen",
  ],
  "BS Standard": [
    "Orders, DSR and sales targets for your whole sales team",
    "Recovery, claims and trade schemes tracked by client and area",
    "Stock across all your distributions, always up to date",
  ],
  "BS Enterprise": [
    "Run several companies and business units in one system",
    "Purchase, import, manufacturing and sales in one flow",
    "Management reports you can export to Excel or PDF",
  ],
  "Fuel Station Manager": [
    "Shift, nozzle and tank-dip records for every shift",
    "Credit sales billed and recovered on time",
    "Control several stations from one place",
  ],
  HMIS: [
    "Paperless OPD, admissions, lab and pharmacy",
    "Built around Punjab Healthcare Commission service standards",
    "Dashboards for quick management decisions",
  ],
  Labiz: [
    "From booking to result, with pathologist approval before printing",
    "Report templates per test and SMS alerts to patients",
    "Panel discounts, receivables and strong cash controls",
  ],
  "Property Manager": [
    "All schemes, phases and plots in one place",
    "Instalments, recovery and plot transfers tracked",
    "Agents, registries and legal notices on record",
  ],
  "Agri Manager": [
    "Land, crops and activity schedules planned season by season",
    "Input and output analysis for every crop",
    "Labour, land leasing and accounts in one system",
  ],
  "Bookshop Manager": [
    "Books and stationery with barcode printing",
    "Demands, quotations and exhibitions handled",
    "Daily sales and accounts closing",
  ],
  "Auto Dealer": [
    "Sales, service and spare parts (3S) in one system",
    "Bookings, dispatch and invoicing with full vehicle detail",
    "Repair orders, warranty and insurance tracked",
  ],
  Accounting: [
    "Cash, bank and general vouchers with ready ledgers",
    "Trial balance, income statement and balance sheet at a click",
    "Working capital and comparison reports",
  ],
};

export const outcomesFor = (key: string): string[] =>
  OUTCOMES[key] ?? ["Billing, stock and accounts in one system", "Reports that show how your business is doing", "Local support from the Edusoft team"];

// Short excerpts from client testimonials published on edusoftsolutions.com, matched by business type.
export const TESTIMONIALS: Record<string, { quote: string; who: string; firm: string }> = {
  Pharmacy: { quote: "Clients visit and re-visit us due to our fast service", who: "Mr. Zaka Ullah", firm: "Ahsan Medicine" },
  "Restaurant & Food": { quote: "All our records are now organized", who: "Mr. Yasir", firm: "Tasty Foods" },
  "Distribution & Trading": { quote: "Everything is going smoothly", who: "Shahzad Khan, Owner", firm: "SS Enterprises" },
  "Real Estate": { quote: "None of them compared to eduPropertyManager", who: "M Raheel Ali", firm: "Property client" },
  "Retail & Mart": { quote: "We haven't even thought about any other software", who: "Mr. Ejaz", firm: "Food Festival" },
};
