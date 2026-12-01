<script setup lang="ts">
const { data } = await useFetch<any[]>('/api/topics', { key: 'topics' });
useSeoMeta({ title: 'Chủ đề', description: 'Đọc SWIN VIBES theo chủ đề.' });
</script>
<template>
  <div class="wrap">
    <header style="padding-top:36px"><p class="kicker">Khám phá</p><h1>Chủ đề</h1></header>
    <ul class="topics">
      <li v-for="t in data" :key="t.slug"><NuxtLink :to="`/chu-de/${t.slug}`">{{ t.name }}</NuxtLink></li>
    </ul>
  </div>
</template>
<style scoped>
.topics { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }
.topics a { display: block; background: var(--card); padding: 12px 18px; text-decoration: none; font-weight: 800; color: var(--navy); box-shadow: 0 1px 4px rgba(0,0,0,.08); }
.topics a:hover { color: var(--red); }
</style>
