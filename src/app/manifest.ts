import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Private Network", short_name: "Private Network", start_url: "/", display: "browser",
    description: "Get paid to share businesses on your WhatsApp Status.",
    background_color: "#f4ecf8", theme_color: "#f4ecf8",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
