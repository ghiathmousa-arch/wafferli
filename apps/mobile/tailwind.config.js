/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // Android needs one font family per weight; use the `weight` prop of components/ui/text.
      fontFamily: {
        sans: ["NotoSansArabic_400Regular"],
        "sans-medium": ["NotoSansArabic_500Medium"],
        "sans-bold": ["NotoSansArabic_700Bold"],
      },
    },
  },
  plugins: [],
};
