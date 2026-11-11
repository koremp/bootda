import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://bootda.my/intro" },
    { url: "https://bootda.my/privacy" },
  ];
}
