<script setup lang="ts">
// Function title templates are runtime-only (nuxt.config must stay serializable).
useHead({ titleTemplate: (t?: string) => (t ? `${t} · SWIN VIBES` : 'SWIN VIBES — The Swinburne Vietnam Student Magazine') });
</script>
<template>
  <a href="#main" class="skip">Bỏ qua tới nội dung</a>
  <SiteHeader />
  <main id="main"><NuxtPage /></main>
  <SiteFooter />
</template>
