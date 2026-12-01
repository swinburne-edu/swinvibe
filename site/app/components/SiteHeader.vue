<script setup lang="ts">
const route = useRoute();
const open = ref(false);
watch(() => route.fullPath, () => { open.value = false; });
const links = [
  { to: '/', label: 'Số mới nhất' },
  { to: '/so', label: 'Các số' },
  { to: '/chu-de', label: 'Chủ đề' },
  { to: '/tim-kiem', label: 'Tìm kiếm' },
];
</script>
<template>
  <header class="hdr">
    <div class="bar" />
    <div class="wrap row">
      <NuxtLink to="/" class="logo" aria-label="SWIN VIBES — trang chủ">SWIN<b>VIBES</b></NuxtLink>
      <button class="burger" :aria-expanded="open" aria-controls="main-nav" @click="open = !open">
        <span class="sr-only">Menu</span><span aria-hidden="true">☰</span>
      </button>
      <nav id="main-nav" :class="{ open }" aria-label="Điều hướng chính">
        <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="nav-link" :class="{ active: l.to === '/' ? route.path === '/' : route.path.startsWith(l.to) }">{{ l.label }}</NuxtLink>
      </nav>
    </div>
  </header>
</template>
<style scoped>
.hdr { background: var(--paper); border-bottom: 1.5px solid var(--rule); position: sticky; top: 0; z-index: 20; }
.bar { height: 5px; background: #213547; }
.row { display: flex; align-items: center; justify-content: space-between; min-height: 64px; gap: 16px; }
.logo { font-weight: 800; font-size: 24px; letter-spacing: .04em; color: var(--navy); text-decoration: none; }
.logo b { color: var(--red); }
nav { display: flex; gap: 22px; }
.nav-link { text-decoration: none; font-weight: 700; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); padding: 6px 0; border-bottom: 2px solid transparent; }
.nav-link:hover, .nav-link.active { color: var(--navy); border-color: var(--red); }
.burger { display: none; background: none; border: 0; font-size: 26px; color: var(--navy); cursor: pointer; }
@media (max-width: 720px) {
  .burger { display: block; }
  nav { display: none; position: absolute; left: 0; right: 0; top: 69px; flex-direction: column; gap: 0; background: var(--paper); border-bottom: 1.5px solid var(--rule); padding: 8px 16px 16px; }
  nav.open { display: flex; }
  .nav-link { padding: 12px 0; }
}
</style>
