export function companyUrl(value: string): string;
export function parseCompany(html: string): {
  state: string;
  name: string;
  rating?: number;
  reviewCount?: number;
};
export function crawlCompany(
  value: string,
): Promise<{
  state: string;
  name?: string;
  url?: string;
  rating?: number;
  reviewCount?: number;
  checkedAt?: string;
}>;
