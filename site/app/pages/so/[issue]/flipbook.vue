<script setup lang="ts">
const route = useRoute();
const slug = String(route.params.issue);
const { data, error } = await useFetch<any>(`/api/issues/${slug}`, { key: `issue-${slug}` });
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 404, statusMessage: 'Không tìm thấy số báo', fatal: true });
const issue = computed(() => data.value!.issue);
const pages = computed(() => (Array.isArray(issue.value.flipbook_pages) ? issue.value.flipbook_pages : []));
const asset = useAsset();
useSeoMeta({ title: () => `Bản lật trang · Số ${pad2(issue.value.number)}`, description: () => issue.value.title });
</script>
<template>
  <div v-if="data" class="fb">
    <div class="wrap top">
      <div>
        <p class="kicker">Issue {{ pad2(issue.number) }} · {{ issue.month_label }}</p>
        <h1 class="t">Bản lật trang</h1>
      </div>
      <div class="actions">
        <NuxtLink :to="`/so/${issue.slug}`" class="btn ghost">Đọc bản web</NuxtLink>
        <a v-if="issue.pdf_file" :href="`${asset(issue.pdf_file)}?download`" class="btn" download>Tải PDF</a>
      </div>
    </div>
    <div class="wrap">
      <ClientOnly>
        <FlipbookViewer v-if="pages.length" :pages="pages" :title="`SWIN VIBES số ${pad2(issue.number)}`" />
        <template #fallback>
          <p class="empty">Đang tải bản lật trang…</p>
        </template>
      </ClientOnly>
      <p v-if="!pages.length" class="empty">Số này chưa có bản lật trang.</p>
      <noscript>
        <div class="static"><img v-for="p in pages" :key="p.page" :src="asset(p.image)" :alt="`Trang ${p.page}`" loading="lazy" /></div>
      </noscript>
    </div>
  </div>
</template>
<style scoped>
.fb { background: #2a3640; min-height: 80vh; padding: 24px 0 48px; color: #fff; }
.top { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
.t { color: #fff; margin: 0; }
.kicker { color: #F08A97; }
.actions { display: flex; gap: 10px; flex-wrap: wrap; }
.fb .btn.ghost { color: #fff; border-color: #fff; }
.empty { color: #cfd8dd; }
.static { display: grid; gap: 12px; }
</style>
