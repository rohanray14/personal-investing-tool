import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        cream: {
          50: "#FDFBF7",
          100: "#FAF6EE",
          200: "#F5EEE0",
        },
        forest: {
          600: "#2F4F3F",
          700: "#264032",
          800: "#1D3226",
          900: "#15241B",
        },
        sage: {
          100: "#E8EDE9",
          200: "#D1DCD3",
          300: "#B3C5B6",
          400: "#8AA88F",
          500: "#6B8F72",
        },
        sand: {
          100: "#F5F0E8",
          200: "#EBE2D4",
          300: "#D4C5A9",
          400: "#B8A67E",
        },
        amber: {
          50: "#FFF8EB",
          100: "#FEECC1",
          600: "#B45309",
          700: "#92400E",
        },
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
