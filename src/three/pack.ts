/** Read a packed file. Packs travel as text inside JSON, which every viewer is allowed to load. */
export async function unpack(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const { gz } = await r.json() as { gz: string }, s = atob(gz), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
