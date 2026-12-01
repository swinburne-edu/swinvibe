/** URL of a Directus file, optionally through a named preset (thumb, card, content, hero, cover, og). */
export function useAsset() {
  const base = useRuntimeConfig().public.assetsBase.replace(/\/$/, '');
  return (file: any, preset?: string) => {
    const id = file && typeof file === 'object' ? file.id : file;
    if (!id) return '';
    return `${base}/assets/${id}${preset ? `?key=${preset}` : ''}`;
  };
}

export const pad2 = (n: unknown) => String(n ?? '').padStart(2, '0');
export const TONES: Record<string, string> = { cream: '#FAF7F0', blue: '#EAF1F4', beige: '#F5EDE0', mint: '#EAF2EC', lavender: '#F1EEF6' };
