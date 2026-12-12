import assets from './buyer-walkthrough-assets.mjs';

export const BUYER_WALKTHROUGH = '/buyer/walkthrough';

// No credentials, request identity, datastore, provider calls, or writes.
// Leave every original /buyer route outside this isolated viewer.
export function buyerWalkthrough(pathname, method) {
  if(pathname!==BUYER_WALKTHROUGH&&!pathname.startsWith(BUYER_WALKTHROUGH+'/'))return null;
  if(method!=='GET'&&method!=='HEAD')return {status:405,body:'Method not allowed',headers:{Allow:'GET, HEAD','Content-Type':'text/plain; charset=utf-8'}};
  const normalized=pathname.replace(/\/$/,'');
  const entry=Object.hasOwn(assets,normalized)?assets[normalized]:null;
  if(!entry)return {status:404,body:method==='HEAD'?null:'Not found',headers:{'Content-Type':'text/plain; charset=utf-8'}};
  return {
    status:200, body:method==='HEAD'?null:entry[0],
    headers:{
      'Content-Type':entry[1], 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'",
    },
  };
}
