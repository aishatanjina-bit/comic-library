import type { Packet } from './types'
/* Letters between two readers. Each visit makes a fresh key pair; the public half is on the reader's card.
   Two readers work out the same secret from each other's card, and nobody else on the page can. */
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const
const out = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))), back = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
export class Letters {
  private mine: Promise<CryptoKeyPair | null> = (async () => { try { return await crypto.subtle.generateKey(EC, false, ['deriveKey']) as CryptoKeyPair } catch { return null } })(); private shared = new Map<string, Promise<CryptoKey>>()
  async key() { const m = await this.mine; return m ? out(await crypto.subtle.exportKey('raw', m.publicKey)) : '' }
  private secret(theirs: string) { let p = this.shared.get(theirs); if (!p) { p = (async () => { const m = await this.mine; if (!m) throw new Error('no key'); return crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', back(theirs), EC, false, []) }, m.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) })(); this.shared.set(theirs, p) } return p }
  async seal(theirs: string, p: Packet) { try { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.secret(theirs), new TextEncoder().encode(JSON.stringify(p))); return { iv: out(iv), ct: out(ct) } } catch { return null } }
  async open(theirs: string, iv: string, ct: string): Promise<unknown> { try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: back(iv) }, await this.secret(theirs), back(ct)))) } catch { return null } }
}
