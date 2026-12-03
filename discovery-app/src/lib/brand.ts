// Edusoft System Solutions brand (logo, colours and product names from edusoftsolutions.com).
export const BRAND = {
  company: "Edusoft",
  appName: "Edusoft Client Discovery",
  tagline: "Business software trusted across Pakistan since 2000",
  accent: "#029640", // Edusoft green: buttons, highlights, prospect pin
  accent2: "#F6B54C", // Edusoft orange swoosh
  logo: "/brand/logo-light.png", // full wordmark, dark text for light backgrounds
  mark: "/brand/mark.svg", // round "E" mark used for pins and the favicon
};

// Internal family key -> official product name on edusoftsolutions.com
const PRODUCT: Record<string, string> = {
  BSRT: "Business Solution Retail",
  "Store Manager": "Store Manager",
  RMS: "Restaurant Manager",
  "Pharmacy ERP": "Pharma Manager",
  "BS Standard": "Business Solution Standard",
  "BS Enterprise": "Business Solution Enterprise",
  "Fuel Station Manager": "Fuel Station Manager",
  HMIS: "Hospital Management (HMIS)",
  Labiz: "Labiz Lab Manager",
  "Property Manager": "Property Manager",
  "Agri Manager": "Agri Manager",
  "Bookshop Manager": "Book Shop Manager",
  "ERP Web": "ERP Web",
  "Salon & Services": "Salon Manager",
  "Auto Dealer": "Auto Dealer 3S",
  Accounting: "Accountant Gold",
};

/** "Edusoft Pharma Manager" */
export const product = (key: string) => `${BRAND.company} ${PRODUCT[key] ?? key}`;
/** "Pharma Manager" */
export const shortProduct = (key: string) => PRODUCT[key] ?? key;
export const products = (keys: string[]) => keys.map(product).join(" / ");
