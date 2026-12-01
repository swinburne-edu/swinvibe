<script setup lang="ts">
const props = defineProps<{ article: any; issueSlug?: string; showIssue?: boolean }>();
const asset = useAsset();
const slug = computed(() => props.issueSlug ?? props.article.issue_id?.slug);
</script>
<template>
  <article class="card">
    <NuxtLink :to="`/so/${slug}/${article.slug}`" class="lnk">
      <div class="img">
        <img v-if="article.hero_image" :src="asset(article.hero_image, 'card')" :alt="article.hero_image.description || ''" loading="lazy" width="800" height="533" />
        <span class="page">Trang {{ pad2(article.position) }}</span>
      </div>
      <div class="body">
        <p class="kicker">{{ article.kicker || article.section_label }}</p>
        <h3>{{ article.title }}</h3>
        <p v-if="article.deck" class="deck-s">{{ article.deck }}</p>
        <p class="meta">
          <template v-if="showIssue && article.issue_id">Số {{ pad2(article.issue_id.number) }} · </template>
          {{ article.section_label }}<template v-if="article.reading_minutes"> · {{ article.reading_minutes }} phút đọc</template>
        </p>
      </div>
    </NuxtLink>
  </article>
</template>
<style scoped>
.card { background: var(--card); box-shadow: 0 1px 6px rgba(0,0,0,.08); height: 100%; }
.lnk { text-decoration: none; display: flex; flex-direction: column; height: 100%; }
.img { position: relative; aspect-ratio: 3 / 2; background: var(--box); overflow: hidden; }
.img img { width: 100%; height: 100%; object-fit: cover; }
.page { position: absolute; left: 0; bottom: 0; background: #213547; color: #fff; font-weight: 800; font-size: 12px; padding: 4px 10px; letter-spacing: .04em; }
.body { padding: 14px 16px 16px; }
h3 { font-size: 19px; font-weight: 800; }
.deck-s { color: var(--muted); font-size: 14.5px; margin: 0 0 10px; }
.meta { margin: 0; font-size: 11px; }
.lnk:hover h3 { color: var(--red); }
</style>
