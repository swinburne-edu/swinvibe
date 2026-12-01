<script setup lang="ts">
const { data } = await useFetch<any[]>('/api/issues', { key: 'issues' });
useSeoMeta({ title: 'Các số', description: 'Kho lưu trữ tất cả các số SWIN VIBES.' });
const byYear = computed(() => {
  const groups: Record<string, any[]> = {};
  for (const i of data.value ?? []) {
    const y = i.published_at ? String(new Date(i.published_at).getFullYear()) : '—';
    (groups[y] ||= []).push(i);
  }
  return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
});
</script>
<template>
  <div class="wrap">
    <header style="padding-top:36px">
      <p class="kicker">Kho lưu trữ</p>
      <h1>Các số SWIN VIBES</h1>
    </header>
    <p v-if="!data?.length" class="empty">Chưa có số báo nào được xuất bản.</p>
    <section v-for="[year, list] in byYear" :key="year">
      <div class="section-title"><h2>{{ year }}</h2><span class="meta">{{ list.length }} số</span></div>
      <div class="grid issues"><IssueCard v-for="i in list" :key="i.id" :issue="i" /></div>
    </section>
  </div>
</template>
<style scoped>
.issues { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
</style>
