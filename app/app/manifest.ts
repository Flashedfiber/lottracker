import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lot Tracker — Textile Inventory Console",
    short_name: "Lot Tracker",
    description: "Wholesale textile GR parcel tracking, outbound dispatches, analytics, and daily logs",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#090b10",
    theme_color: "#3b82f6",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
