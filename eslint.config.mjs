import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  ...nextCoreWebVitals,
  {
    // This declaration is checked by tsc; Next’s default parser treats .mts as JS.
    ignores: [".netlify/**", ".next/**", "tmp/**", "src/server/sis-booking/booking-preview.d.mts"],
  },
  {
    // Three older components set state inside effects (atlas-staff-pane,
    // lions-den-activation-checklist, micah-week-gallery). Rewriting them is
    // its own change; until then this stays visible as a warning, not a CI failure.
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
];

export default eslintConfig;
