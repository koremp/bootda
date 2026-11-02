export type Row = {source:string;applicationId:string;company:string;position:string;appliedAt:string;status:string;url:string;notes:string;updatedAt?:string;history?:{from:string;to:string;at:string}[]};
export type Change = {row:Row;id:string;old?:Row;kind:string};
export const fields: (keyof Row)[];
export function normalize(row:Partial<Row>):Row;
export function key(row:Row):string;
export function preview(existing:Row[], incoming:Row[]):Change[];
export function merge(existing:Row[],changes:Change[],now?:string):Row[];
export function parseCSV(text:string):Row[];
export function toCSV(rows:Row[]):string;
