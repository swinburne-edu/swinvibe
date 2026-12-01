<script setup lang="ts">
defineProps<{ issue: any }>();
const asset = useAsset();
</script>
<template>
  <NuxtLink :to="`/so/${issue.slug}`" class="issue">
    <div class="cover">
      <img v-if="issue.cover_image" :src="asset(issue.cover_image, 'cover')" :alt="issue.cover_image.description || `Bìa số ${issue.number}`" loading="lazy" width="620" height="877" />
    </div>
    <p class="meta">Số {{ pad2(issue.number) }} · {{ issue.month_label }}</p>
    <p class="t">{{ issue.title }}</p>
  </NuxtLink>
</template>
<style scoped>
.issue { text-decoration: none; display: block; }
.cover { aspect-ratio: 1240 / 1754; background: var(--box); overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,.12); }
.cover img { width: 100%; height: 100%; object-fit: cover; transition: transform .3s; }
.issue:hover img { transform: scale(1.03); }
.meta { margin: 10px 0 2px; color: var(--red); }
.t { margin: 0; font-weight: 800; color: var(--navy); line-height: 1.3; }
</style>
