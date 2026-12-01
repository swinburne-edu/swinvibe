<script setup lang="ts">
const route = useRoute();
const issueSlug = String(route.params.issue);
const slug = String(route.params.article);
const { data, error } = await useFetch<any>(`/api/articles/${issueSlug}/${slug}`, { key: `article-${issueSlug}-${slug}` });
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 404, statusMessage: 'Không tìm thấy bài viết', fatal: true });
const { data: s } = await useFetch<any>('/api/settings', { key: 'settings' });
const asset = useAsset();
const a = computed(() => data.value!);
const showHero = computed(() => a.value.hero_image && !(['two_photo', 'contact'].includes(a.value.layout) && a.value.content?.[0]?.collection === 'block_gallery'));
const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '');
useSeoMeta({
  title: () => a.value.seo_title || a.value.title,
  description: () => a.value.seo_description || a.value.excerpt || a.value.deck,
  ogType: 'article',
  ogImage: () => asset(a.value.og_image || a.value.hero_image, 'og'),
  articlePublishedTime: () => a.value.published_at,
});
useHead({ link: [{ rel: 'canonical', href: () => a.value.canonical_url || `${site}/so/${issueSlug}/${slug}` }] });
</script>
<template>
  <article v-if="data" class="page" :style="{ '--tone': TONES[a.bg_tone] ?? TONES.cream }">
    <div class="wrap narrow">
      <nav class="crumbs" aria-label="Đường dẫn">
        <NuxtLink :to="`/so/${issueSlug}`">Số {{ pad2(a.issue_id.number) }} · {{ a.issue_id.month_label }}</NuxtLink>
        <span aria-hidden="true">/</span> <span>Trang {{ pad2(a.position) }}</span>
      </nav>
      <header class="head">
        <p v-if="a.kicker" class="kicker">{{ a.kicker }}</p>
        <h1>{{ a.title }}</h1>
        <p v-if="a.deck" class="deck">{{ a.deck }}</p>
        <p class="meta">
          {{ a.section_label }}<template v-if="a.reading_minutes"> · {{ a.reading_minutes }} phút đọc</template>
          <template v-if="a.authors?.length"> · {{ a.authors.map((x: any) => x.contributors_id?.name).filter(Boolean).join(', ') }}</template>
        </p>
      </header>
      <figure v-if="showHero" class="hero">
        <img :src="asset(a.hero_image, 'hero')" :alt="a.hero_image.description || ''" :width="a.hero_image.width" :height="a.hero_image.height" fetchpriority="high" />
        <figcaption v-if="a.hero_caption" class="cap">{{ a.hero_caption }}</figcaption>
      </figure>
      <ArticleBlocks :blocks="a.content" :settings="s?.settings" />
      <p v-if="a.categories?.length" class="topics">
        <NuxtLink v-for="c in a.categories" :key="c.categories_id.slug" :to="`/chu-de/${c.categories_id.slug}`" class="tag">{{ c.categories_id.name }}</NuxtLink>
      </p>
      <footer class="foot">
        <span>Campus life • Student stories</span>
        <span>{{ a.section_label }} &nbsp; {{ pad2(a.position) }} / {{ pad2(a.issue_id.page_count) }}</span>
      </footer>
      <nav class="pager" aria-label="Trang trước / sau">
        <NuxtLink v-if="a.prev" :to="`/so/${issueSlug}/${a.prev.slug}`" class="pg prev"><span class="meta">‹ Trang {{ pad2(a.prev.position) }}</span>{{ a.prev.title }}</NuxtLink>
        <span v-else />
        <NuxtLink v-if="a.next" :to="`/so/${issueSlug}/${a.next.slug}`" class="pg next"><span class="meta">Trang {{ pad2(a.next.position) }} ›</span>{{ a.next.title }}</NuxtLink>
      </nav>
    </div>
  </article>
</template>
<style scoped>
.page { background: var(--tone); padding: 28px 0 40px; }
@media (prefers-color-scheme: dark) { .page { background: var(--paper); } }
.narrow { max-width: 900px; }
.crumbs { font-size: 13px; color: var(--muted); display: flex; gap: 8px; margin-bottom: 18px; }
.crumbs a { color: var(--red); font-weight: 700; text-decoration: none; }
.head { border-top: 6px solid #213547; padding-top: 22px; }
.hero { margin: 0 0 8px; }
.cap { margin-top: 8px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.topics { display: flex; gap: 8px; flex-wrap: wrap; margin: 28px 0 0; }
.tag { background: var(--card); padding: 6px 12px; border-radius: 20px; text-decoration: none; font-size: 13px; font-weight: 700; color: var(--navy); }
.foot { display: flex; justify-content: space-between; margin-top: 36px; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); border-top: 1.5px solid var(--rule); padding-top: 12px; }
.pager { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 24px; }
.pg { background: var(--card); padding: 14px 16px; text-decoration: none; font-weight: 800; color: var(--navy); display: flex; flex-direction: column; gap: 4px; }
.pg.next { text-align: right; }
.pg:hover { color: var(--red); }
</style>
