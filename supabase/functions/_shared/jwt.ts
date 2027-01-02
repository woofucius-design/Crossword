/** The signed passes Apple and Google want from our server. */
const b64 = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const text = (s: string) => new TextEncoder().encode(s);

const WAYS = {
  RS256: { key: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, sign: { name: 'RSASSA-PKCS1-v1_5' } },
  ES256: { key: { name: 'ECDSA', namedCurve: 'P-256' }, sign: { name: 'ECDSA', hash: 'SHA-256' } },
};

/** `pem` is a private key file as the store hands it out. */
export async function signedPass(alg: keyof typeof WAYS, pem: string, claim: object, kid?: string): Promise<string> {
  // A key that went through a settings screen may have its line breaks written out.
  const der = Uint8Array.from(atob(pem.replace(/\\n/g, '').replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, WAYS[alg].key, false, ['sign']);
  const body = [{ alg, typ: 'JWT', ...(kid ? { kid } : {}) }, claim].map((o) => b64(text(JSON.stringify(o)))).join('.');
  return `${body}.${b64(new Uint8Array(await crypto.subtle.sign(WAYS[alg].sign, key, text(body))))}`;
}

/** What a signed message says, without checking who signed it. Only for one that came
 *  straight from the store, or to learn what to ask the store about. */
export function unsealed<T>(jws: string): T {
  const part = jws.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
}
