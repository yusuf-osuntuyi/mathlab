import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      colors: {
        emu: {
          green: "#006633",
          dark: "#004d26",
          light: "#e6f2ec",
          accent: "#008040",
        },
      },
    },
  },
  plugins: [],
};

export default config;
