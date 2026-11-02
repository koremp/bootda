import type {Row} from '../shared/core.mjs';
export function packRecord(raw:unknown):{key:string;data:Row};
export function parseBatch(body:any):any[];
export function validWriteOrigin(request:Request):boolean;
export function readBody(request:Request):Promise<any>;
export const MAX_BODY:number;
