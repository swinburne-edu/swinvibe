<script setup lang="ts">
const route = useRoute();
const slug = String(route.params.issue);
const { data, error } = await useFetch<any>(`/api/issues/${slug}`, { key: `issue-${slug}` });
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 404, statusMessage: 'Không tìm thấy số báo', fatal: true });
const asset = useAsset();
const issue = computed(() => data.value!.issue);
const pdfMb = computed(() => (issue.value.pdf_file?.filesize ? (issue.value.pdf_file.filesize / 1048576).toFixed(1) : null));
useSeoMeta({
  title: () => `Số ${pad2(issue.value.number)} · ${issue.value.month_label}`,
  description: () => issue.value.seo_description || issue.value.tagline || issue.value.title,
  ogImage: () => asset(issue.value.og_image || issue.value.cover_image, 'og'),
});
</script>
<template>
  <div v-if="data">
    <section class="head">
      <div class="wrap head-grid">
        <img v-if="issue.cover_image" class="cover" :src="asset(issue.cover_image, 'cover')" :alt="issue.cover_image.description || 'Ảnh bìa'" width="620" height="877" />
        <div>
          <p class="kicker">Issue {{ pad2(issue.number) }} · {{ issue.month_label }}</p>
          <h1 class="t">{{ issue.title }}</h1>
          <p v-if="issue.tagline" class="deck">{{ issue.tagline }}</p>
          <p v-if="issue.cover_topics?.length" class="meta">{{ issue.cover_topics.join(' • ') }}</p>
          <div class="actions">
            <NuxtLink v-if="issue.flipbook_pages?.length" :to="`/so/${issue.slug}/flipbook`" class="btn">Đọc bản lật trang ({{ issue.flipbook_pages.length }} trang)</NuxtLink>
            <a v-if="issue.pdf_file" :href="`${asset(issue.pdf_file)}?download`" class="btn ghost" download>Tải PDF<template v-if="pdfMb"> · {{ pdfMb }} MB</template></a>
          </div>
          <p v-if="issue.editor_note" class="note">{{ issue.editor_note }}</p>
        </div>
      </div>
    </section>
    <div class="wrap">
      <div class="section-title"><h2>Mục lục</h2><span class="meta">{{ data.articles.length }} trang</span></div>
      <ol class="toc">
        <li v-for="a in data.articles" :key="a.id">
          <NuxtLink :to="`/so/${issue.slug}/${a.slug}`">
            <span class="n">{{ pad2(a.position) }}</span>
            <span class="txt"><span class="k">{{ a.kicker || a.section_label }}</span><span class="title">{{ a.title }}</span><span v-if="a.deck" class="d">{{ a.deck }}</span></span>
            <img v-if="a.hero_image" :src="asset(a.hero_image, 'thumb')" alt="" loading="lazy" width="120" height="90" />
          </NuxtLink>
        </li>
      </ol>
    </div>
  </div>
</template>
<style scoped>
.head { background: var(--paper); border-bottom: 1.5px solid var(--rule); padding: 36px 0; }
.head-grid { display: grid; grid-template-columns: 260px 1fr; gap: 36px; align-items: center; }
@media (max-width: 680px) { .head-grid { grid-template-columns: 1fr; } .cover { max-width: 240px; } }
.cover { box-shadow: 0 8px 28px rgba(0,0,0,.18); }
.t { text-transform: uppercase; }
.actions { display: flex; gap: 12px; flex-wrap: wrap; margin: 18px 0 0; }
.note { margin-top: 18px; color: var(--muted); }
.toc { list-style: none; margin: 0; padding: 0; }
.toc li { border-bottom: 1px solid var(--rule); }
.toc a { display: grid; grid-template-columns: 48px 1fr 120px; gap: 16px; align-items: center; padding: 14px 0; text-decoration: none; }
@media (max-width: 560px) { .toc a { grid-template-columns: 40px 1fr; } .toc img { display: none; } }
.n { font-size: 22px; font-weight: 800; color: var(--red); }
.k { display: block; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.title { display: block; font-size: 19px; font-weight: 800; color: var(--navy); }
.d { display: block; color: var(--muted); font-size: 14px; }
.toc a:hover .title { color: var(--red); }
.toc img { width: 120px; height: 90px; object-fit: cover; }
</style>
