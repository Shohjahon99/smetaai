import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#eef5fb", 100: "#d6e6f4", 500: "#1f5a8f", 600: "#174a78", 700: "#0b3d6b", 900: "#06223d" },
        accent: { 500: "#f59e0b", 600: "#d97706" },
      },
    },
  },
  plugins: [],
};
export default config;
