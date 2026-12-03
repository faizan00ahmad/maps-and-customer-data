// Simple line icons (24px grid, 1.6 stroke) for business types and business models.
const P: Record<string, string> = {
  "Retail & Mart": "M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L20 7H6.2M9 19.5h.01M17 19.5h.01",
  "Restaurant & Food": "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-1.7 1.2-2.5 3.3-2.5 6v3H17V3zM17 12v9",
  Pharmacy: "M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7zM8.5 8.5l7 7",
  "Distribution & Trading": "M3 6h11v10H3zM14 9h4l3 3.5V16h-7M7 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M18.5 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  "Hospital & Lab": "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  Agriculture: "M12 21V10M12 10c0-4 3-7 8-7 0 5-3 8-8 7M12 13c0-3-2.5-5.5-7-5.5 0 4 2.5 6.5 7 5.5",
  Manufacturing: "M3 21V10l5 3V10l5 3V6l8-3v18zM7 17h2M12 17h2M17 17h2",
  "Fuel Station": "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 8h6M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3",
  "Real Estate": "M3 21h18M5 21V9l7-5 7 5v12M10 21v-5h4v5",
  Education: "M2 9l10-5 10 5-10 5zM6 11v5c2 2 10 2 12 0v-5M22 9v6",
  Services: "M14.7 6.3a4 4 0 0 0-5.3 5.3L3 18l3 3 6.4-6.4a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.8-.7-.7-2.8z",
  Other: "M5 12h.01M12 12h.01M19 12h.01",
  "Single Outlet": "M4 10l1.5-5h13L20 10M4 10v10h16V10M4 10h16M10 20v-5h4v5",
  Chain: "M2 11l1-4h7l1 4M2 11v8h9v-8M13 11l1-4h7l1 4M13 11v8h9v-8M2 11h9M13 11h9",
  Wholesale: "M3 8l9-5 9 5v13H3zM7 21v-8h10v8M7 17h10",
  Hybrid: "M3 10l1.5-5h7L13 10M3 10v10h10V10M3 10h10M16 8h5v13h-5M18 12h1M18 16h1",
};

export function TypeIcon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name] ?? P.Other} />
    </svg>
  );
}
