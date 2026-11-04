import type { Row, CompanyInfo } from "../shared/core.mjs";
export function companyInfo(rows: Row[]): CompanyInfo | undefined;
export const stages: string[];
export const statusOptions: string[];
export function companyKey(name: string): string;
export function groupCompanies<T extends Row>(
  rows: T[],
): { id: string; name: string; rows: T[] }[];
export function stageFor(status: string): string;
export function jobplanetSearch(company: string): string;

export function groupApplicationDates<T extends Row>(
  rows: T[],
): { date: string; rows: T[] }[];
