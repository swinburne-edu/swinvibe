<script setup lang="ts">
// Page-turning reader built on StPageFlip (MIT). Keyboard: ←/→. Deep link: #page=N.
const props = defineProps<{ pages: Array<{ page: number; image: string; thumb: string; width: number; height: number }>; title: string }>();
const asset = useAsset();
const book = ref<HTMLElement | null>(null);
const current = ref(1);
let flip: any = null;

function go(n: number) { flip?.flip(Math.max(0, Math.min(props.pages.length - 1, n - 1))); }
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowRight') flip?.flipNext();
  if (e.key === 'ArrowLeft') flip?.flipPrev();
}

onMounted(async () => {
  const { PageFlip } = await import('page-flip');
  const first = props.pages[0];
  const ratio = first ? first.height / first.width : 1.414;
  flip = new PageFlip(book.value!, {
    width: 550, height: Math.round(550 * ratio), size: 'stretch', minWidth: 280, maxWidth: 900,
    minHeight: Math.round(280 * ratio), maxHeight: Math.round(900 * ratio),
    showCover: true, usePortrait: true, mobileScrollSupport: true, maxShadowOpacity: 0.4,
  });
  flip.loadFromHTML(book.value!.querySelectorAll('.pg'));
  flip.on('flip', (e: any) => {
    current.value = e.data + 1;
    history.replaceState(null, '', `#page=${current.value}`);
  });
  const m = location.hash.match(/page=(\d+)/);
  if (m) flip.turnToPage(Math.max(0, Math.min(props.pages.length - 1, Number(m[1]) - 1)));
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); flip?.destroy?.(); });
</script>
<template>
  <div class="viewer">
    <div ref="book" class="book" :aria-label="`Bản lật trang: ${title}`">
      <div v-for="p in pages" :key="p.page" class="pg" :data-density="p.page === 1 || p.page === pages.length ? 'hard' : 'soft'">
        <img :src="asset(p.image)" :alt="`${title} — trang ${p.page}`" :loading="p.page <= 3 ? 'eager' : 'lazy'" />
      </div>
    </div>
    <div class="controls" role="group" aria-label="Điều khiển lật trang">
      <button class="btn ghost" aria-label="Trang trước" @click="flip?.flipPrev()">‹ Trước</button>
      <label class="sr-only" for="goto">Tới trang</label>
      <select id="goto" :value="current" @change="go(Number(($event.target as HTMLSelectElement).value))">
        <option v-for="p in pages" :key="p.page" :value="p.page">Trang {{ p.page }} / {{ pages.length }}</option>
      </select>
      <button class="btn ghost" aria-label="Trang sau" @click="flip?.flipNext()">Sau ›</button>
    </div>
  </div>
</template>
<style scoped>
.viewer { display: flex; flex-direction: column; align-items: center; gap: 16px; }
.book { width: 100%; max-width: 1100px; margin: 0 auto; }
.pg { background: #fff; }
.pg img { width: 100%; height: 100%; object-fit: contain; }
.controls { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: center; }
select { font: inherit; padding: 9px 10px; border: 2px solid var(--rule); background: var(--card); color: var(--ink); border-radius: 4px; }
</style>
