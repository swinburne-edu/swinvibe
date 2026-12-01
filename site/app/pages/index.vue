<script setup lang="ts">
const { data } = await useFetch<any>('/api/home', { key: 'home' });
const asset = useAsset();
const latest = computed(() => data.value?.latest);
const site = useRuntimeConfig().public.siteUrl;
useSeoMeta({
  title: () => (latest.value ? `Số ${pad2(latest.value.number)} · ${latest.value.month_label}` : undefined),
  description: 'SWIN VIBES — tạp chí sinh viên Swinburne Vietnam: con người, khoảnh khắc và cơ hội.',
  ogImage: () => (latest.value?.cover_image ? asset(latest.value.cover_image, 'og') : undefined),
  ogUrl: site,
});
</script>
<template>
  <div>
    <section v-if="latest" class="hero">
      <div class="wrap hero-grid">
        <NuxtLink :to="`/so/${latest.slug}`" class="cover">
          <img v-if="latest.cover_image" :src="asset(latest.cover_image, 'cover')" :alt="latest.cover_image.description || 'Ảnh bìa'" width="620" height="877" fetchpriority="high" />
        </NuxtLink>
        <div class="intro">
          <p class="kicker">Số mới · Issue {{ pad2(latest.number) }} · {{ latest.month_label }}</p>
          <h1 class="cover-title">{{ latest.title }}</h1>
          <p v-if="latest.tagline" class="deck">{{ latest.tagline }}</p>
          <p v-if="latest.cover_topics?.length" class="meta">{{ latest.cover_topics.join(' • ') }}</p>
          <div class="actions">
            <NuxtLink :to="`/so/${latest.slug}`" class="btn">Đọc số này</NuxtLink>
            <NuxtLink :to="`/so/${latest.slug}/flipbook`" class="btn ghost">Đọc bản lật trang</NuxtLink>
            <a v-if="latest.pdf_file" :href="`${asset(latest.pdf_file)}?download`" class="btn ghost" download>Tải PDF</a>
          </div>
        </div>
      </div>
    </section>

    <div class="wrap">
      <template v-if="latest">
        <div class="section-title"><h2>Trong số này</h2><span class="meta">{{ data!.articles.length }} trang</span></div>
        <div class="grid">
          <ArticleCard v-for="a in data!.articles.filter((x: any) => x.layout !== 'cover')" :key="a.id" :article="a" :issue-slug="latest.slug" />
        </div>
      </template>
      <p v-else class="empty">Chưa có số báo nào được xuất bản. Hãy quay lại sau nhé!</p>

      <template v-if="data?.previous?.length">
        <div class="section-title"><h2>Các số trước</h2><NuxtLink to="/so" class="meta">Xem tất cả →</NuxtLink></div>
        <div class="grid issues"><IssueCard v-for="i in data.previous" :key="i.id" :issue="i" /></div>
      </template>
    </div>
  </div>
</template>
<style scoped>
.hero { background: var(--paper); border-bottom: 1.5px solid var(--rule); padding: 40px 0 48px; }
.hero-grid { display: grid; grid-template-columns: minmax(240px, 420px) 1fr; gap: 48px; align-items: center; }
@media (max-width: 760px) { .hero-grid { grid-template-columns: 1fr; gap: 24px; } .cover { max-width: 360px; } }
.cover img { box-shadow: 0 10px 40px rgba(0,0,0,.2); }
.cover-title { text-transform: uppercase; font-size: clamp(30px, 4.6vw, 54px); }
.actions { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 22px; }
.issues { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
</style>
