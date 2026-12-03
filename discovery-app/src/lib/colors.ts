// One calm, Apple-style system colour per business type (used by pins, list dots and the type picker).
const COLOR: Record<string, string> = {
  "Retail & Mart": "#0a84ff",
  "Restaurant & Food": "#ff9f0a",
  Pharmacy: "#30d158",
  "Distribution & Trading": "#bf5af2",
  "Hospital & Lab": "#ff375f",
  Agriculture: "#32ade6",
  Manufacturing: "#8e8e93",
  "Fuel Station": "#e6b800",
  "Real Estate": "#ac8e68",
  Education: "#5e5ce6",
  Services: "#40c8c0",
  Other: "#a1a1a6",
};

export const typeColor = (t: string) => COLOR[t] ?? "#a1a1a6";
