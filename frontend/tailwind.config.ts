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
        navy: {
          DEFAULT: "#0F2B4C",
          mid: "#1A4D7C",
          light: "#245A8A",
        },
        blue: {
          steel: "#4A90B8",
          light: "#6BA8CE",
          pale: "#A3CCE0",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          raised: "#F7FAFC",
          fog: "#E8EEF2",
          divider: "#D1DCE5",
        },
        text: {
          primary: "#0F2B4C",
          secondary: "#4A6480",
          muted: "#7B95A8",
          inverse: "#FFFFFF",
        },
        accent: {
          green: "#10B981",
          "green-bg": "#ECFDF5",
          red: "#EF4444",
          "red-bg": "#FEF2F2",
          amber: "#F59E0B",
          "amber-bg": "#FFFBEB",
        },
      },
      fontFamily: {
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      fontSize: {
        "display": ["32px", { lineHeight: "1.2", fontWeight: "800" }],
        "heading": ["20px", { lineHeight: "1.3", fontWeight: "700" }],
        "subheading": ["16px", { lineHeight: "1.4", fontWeight: "600" }],
        "body": ["14px", { lineHeight: "1.5", fontWeight: "400" }],
        "caption": ["12px", { lineHeight: "1.4", fontWeight: "400" }],
        "mono-lg": ["20px", { lineHeight: "1.3", fontWeight: "500" }],
        "mono-md": ["14px", { lineHeight: "1.4", fontWeight: "500" }],
        "mono-sm": ["12px", { lineHeight: "1.4", fontWeight: "400" }],
      },
      borderRadius: {
        card: "12px",
        btn: "8px",
        input: "8px",
        chip: "16px",
      },
      spacing: {
        "card": "24px",
        "section": "32px",
        "sidebar": "240px",
      },
    },
  },
  plugins: [],
};
export default config;
