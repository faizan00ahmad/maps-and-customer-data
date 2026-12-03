import type { Config } from "tailwindcss";
import { BRAND } from "./src/lib/brand";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: BRAND.accent,
      },
    },
  },
  plugins: [],
};
export default config;
