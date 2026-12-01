<script setup lang="ts">
const slug = String(useRoute().params.slug);
const { data, error } = await useFetch<any>(`/api/topics/${slug}`, { key: `topic-${slug}` });
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 404, statusMessage: 'Không tìm thấy chủ đề', fatal: true });
useSeoMeta({ title: () => data.value?.topic.name, description: () => data.value?.topic.description || `Bài viết chủ đề ${data.value?.topic.name}` });
</script>
<template>
  <div v-if="data" class="wrap">
    <header style="padding-top:36px">
      <p class="kicker">Chủ đề</p>
      <h1>{{ data.topic.name }}</h1>
      <p v-if="data.topic.description" class="deck">{{ data.topic.description }}</p>
    </header>
    <p v-if="!data.articles.length" class="empty">Chưa có bài viết nào trong chủ đề này.</p>
    <div class="grid" style="margin-top:24px">
      <ArticleCard v-for="a in data.articles" :key="a.id" :article="a" show-issue />
    </div>
  </div>
</template>
