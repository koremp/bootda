export function requestOrigin(request:Request){
 const url=new URL(request.url);const host=request.headers.get('host')||url.host;
 const protocol=request.headers.get('x-forwarded-proto')?.split(',')[0].trim()||url.protocol.slice(0,-1);
 if(!['http','https'].includes(protocol))throw Error('Invalid request protocol');
 return protocol+'://'+host;
}
