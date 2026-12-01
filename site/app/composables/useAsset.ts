/**
 * Absolute URL of a CMS file, optionally through a named preset (thumb, card, content, hero, cover, og).
 * Defaults to this site's own /assets proxy (server/routes/assets/[id].get.ts) — the CMS is not public.
 * Set NUXT_PUBLIC_ASSETS_BASE only to point at a CDN in front of that proxy.
 */
export function useAsset() {
  const c = useRuntimeConfig().public;
  const base = (c.assetsBase || c.siteUrl).replace(/\/$/, '');
  return (file: any, preset?: string) => {
    const id = file && typeof file === 'object' ? file.id : file;
    if (!id) return '';
    return `${base}/assets/${id}${preset ? `?key=${preset}` : ''}`;
  };
}

export const pad2 = (n: unknown) => String(n ?? '').padStart(2, '0');
export const TONES: Record<string, string> = { cream: '#FAF7F0', blue: '#EAF1F4', beige: '#F5EDE0', mint: '#EAF2EC', lavender: '#F1EEF6' };
