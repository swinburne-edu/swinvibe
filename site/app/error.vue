<script setup lang="ts">
const props = defineProps<{ error: { statusCode?: number; statusMessage?: string } }>();
useHead({ title: props.error.statusCode === 404 ? 'Không tìm thấy' : 'Lỗi' });
</script>
<template>
  <SiteHeader />
  <main id="main" class="wrap" style="padding:64px 16px;min-height:50vh">
    <p class="kicker">Lỗi {{ error.statusCode }}</p>
    <h1>{{ error.statusCode === 404 ? 'Không tìm thấy trang' : 'Đã có lỗi xảy ra' }}</h1>
    <p class="deck">{{ error.statusCode === 404 ? (error.statusMessage || 'Trang bạn tìm có thể đã được gỡ hoặc chưa xuất bản.') : 'Vui lòng thử lại sau ít phút.' }}</p>
    <button class="btn" @click="clearError({ redirect: '/' })">Về trang chủ</button>
  </main>
  <SiteFooter />
</template>
