export default function manifest() {
  return {
    name: "Anchor — Precision Vector & Layout Design Studio",
    short_name: "Anchor",
    description:
      "Compose infinite vector artboards, responsive auto-layout frames, live design tokens, and cloud collaboration.",
    start_url: "/",
    display: "standalone",
    background_color: "#141415",
    theme_color: "#10B981",
    icons: [
      {
        src: "/brand-logo-light.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/brand-logo-dark.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
