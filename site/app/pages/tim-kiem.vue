<script setup lang="ts">
const route = useRoute();
const router = useRouter();
const q = ref(String(route.query.q ?? ''));
const query = computed(() => String(route.query.q ?? '').trim());
const { data, pending } = await useFetch<any>('/api/search', { query: { q: query }, key: 'search', watch: [query] });
useSeoMeta({ title: 'Tìm kiếm', robots: 'noindex' });
function submit() { router.push({ query: q.value.trim() ? { q: q.value.trim() } : {} }); }
</script>
<template>
  <div class="wrap">
    <header style="padding-top:36px"><p class="kicker">Tìm kiếm</p><h1>Tìm bài viết</h1></header>
    <form role="search" class="search" @submit.prevent="submit">
      <label for="q" class="sr-only">Từ khoá</label>
      <input id="q" v-model="q" type="search" name="q" placeholder="vd: graduation, Global Gateway…" maxlength="100" autocomplete="off" />
      <button class="btn" type="submit">Tìm</button>
    </form>
    <p v-if="pending" class="empty" aria-live="polite">Đang tìm…</p>
    <template v-else-if="query.length >= 2">
      <p class="meta" aria-live="polite">{{ data?.results.length ?? 0 }} kết quả cho “{{ query }}”</p>
      <div class="grid" style="margin-top:16px"><ArticleCard v-for="a in data?.results" :key="a.id" :article="a" show-issue /></div>
      <p v-if="!data?.results.length" class="empty">Không tìm thấy bài viết phù hợp.</p>
    </template>
    <p v-else class="empty">Nhập ít nhất 2 ký tự để tìm.</p>
  </div>
</template>
<style scoped>
.search { display: flex; gap: 10px; margin: 20px 0; max-width: 640px; }
.search input { flex: 1; font: inherit; font-size: 17px; padding: 10px 14px; border: 2px solid var(--rule); background: var(--card); color: var(--ink); border-radius: 4px; }
</style>
