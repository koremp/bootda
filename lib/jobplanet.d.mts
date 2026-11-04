export function companyUrl(value: string): string;
export function parseCompany(html: string): {
  state: string;
  name: string;
  logoUrl?: string;
  rating?: number;
  reviewCount?: number;
};
export function crawlCompany(value: string): Promise<{
  state: string;
  name?: string;
  url?: string;
  logoUrl?: string;
  rating?: number;
  reviewCount?: number;
  checkedAt?: string;
}>;

export type DiscoveryResult = {
  state: string;
  url?: string;
  name?: string;
  logoUrl?: string;
  rating?: number;
  reviewCount?: number;
  checkedAt?: string;
  matched?: boolean;
  candidates?: { name: string; url: string }[];
};
export function parseCompanyCandidates(
  html: string,
): { name: string; url: string }[];
export function resolveCompany(company: string): Promise<DiscoveryResult>;
