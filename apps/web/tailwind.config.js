/** @type {import('tailwindcss').Config} */
// "The Register": one ink-navy + register-blue system shared by the admin,
// teacher, student and parent portals. `portal` and `academic` now resolve to
// the same blue so every portal button/link matches.
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#0B1F3A",
          light: "#163258",
          dark: "#071527",
        },
        academic: {
          DEFAULT: "#1E4C8A",
          light: "#2A5FA6",
        },
        portal: {
          DEFAULT: "#1E4C8A",
          dark: "#0B1F3A",
          soft: "#E8EEF7",
        },
        gold: {
          DEFAULT: "#C9A227",
          light: "#E0BE55",
          dark: "#9C7D1B",
        },
        neutral: {
          50: "#F7F8FA",
          100: "#F2F4F7",
          200: "#E4E8EE",
          300: "#CDD4DE",
        },
        rule: "#DDE2EA",
        present: { DEFAULT: "#0F8A5F", soft: "#E3F4EC" },
        absent: { DEFAULT: "#C8372D", soft: "#FBE9E7" },
        late: { DEFAULT: "#B7791F", soft: "#FBF1DC" },
      },
      borderRadius: {
        // One radius for surfaces, one for controls — no 3xl pills everywhere.
        surface: "14px",
        control: "10px",
      },
      boxShadow: {
        surface: "0 1px 0 rgba(11,31,58,0.04), 0 1px 3px rgba(11,31,58,0.06)",
        bar: "0 -6px 20px rgba(11,31,58,0.10)",
      },
      fontFamily: {
        display: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
