import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://boot-da.vercel.app/intro" },
    { url: "https://boot-da.vercel.app/privacy" },
  ];
}
