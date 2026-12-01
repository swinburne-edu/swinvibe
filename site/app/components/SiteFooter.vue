<script setup lang="ts">
const { data } = await useFetch('/api/settings', { key: 'settings' });
const s = computed(() => (data.value as any)?.settings ?? {});
</script>
<template>
  <footer class="ftr">
    <div class="wrap cols">
      <div>
        <p class="logo">SWIN<b>VIBES</b></p>
        <p class="meta">{{ s.site_tagline || 'The Swinburne Vietnam Student Magazine' }}</p>
        <p class="small">Campus life • Student stories</p>
      </div>
      <div v-if="s.campuses?.length">
        <p class="meta">Liên hệ</p>
        <p v-if="s.hotline" class="small">Hotline: {{ s.hotline }}</p>
        <p v-for="c in s.campuses" :key="c.city" class="small"><b>{{ c.city }}:</b> {{ c.address }}</p>
      </div>
      <div>
        <p class="meta">Khám phá</p>
        <p class="small"><NuxtLink to="/so">Kho các số</NuxtLink> · <NuxtLink to="/chu-de">Chủ đề</NuxtLink> · <a href="/feed.xml">RSS</a></p>
        <p v-if="s.official_website" class="small">Website: {{ s.official_website }}</p>
      </div>
    </div>
  </footer>
</template>
<style scoped>
.ftr { margin-top: 64px; background: #213547; color: #DDE5EA; padding: 36px 0 44px; }
.cols { display: grid; gap: 28px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.logo { font-weight: 800; font-size: 22px; letter-spacing: .04em; color: #fff; margin: 0 0 6px; }
.logo b { color: #F08A97; }
.meta { color: #AFC0CA; margin: 0 0 8px; }
.small { font-size: 14px; margin: 4px 0; }
a { color: #fff; }
</style>
