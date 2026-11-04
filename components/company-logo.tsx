"use client";
import { useState } from "react";
import { logoUrl, type Row } from "@/shared/core.mjs";

export function CompanyLogo({ rows, className = "size-10" }: { rows: Row[]; className?: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  // Prefer application logos. Only use Jobplanet when no application has a logo.
  const collected = rows.map(row => logoUrl(row.logoUrl)).filter((url): url is string => !!url);
  const candidates = collected.length ? collected : rows.map(row => logoUrl(row.jobplanet?.logoUrl)).filter((url): url is string => !!url);
  const src = candidates.find(url => !failed.includes(url));
  if (!src) return null;
  // External image hosts vary per employer; do not proxy arbitrary URLs through the server.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className={`shrink-0 rounded-lg object-contain ${className}`} onError={() => setFailed(previous => [...previous, src])} />;
}
