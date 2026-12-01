// SWIN VIBES reader site — Nuxt 4 SSR. Content comes from Directus via a server-only Site Reader token.
const CACHE = 60 * 60; // pages are cached for 1h and purged instantly by the CMS webhook (/api/revalidate)

export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  devtools: { enabled: false },
  css: ['~/assets/main.css'],

  runtimeConfig: {
    directusUrl: 'http://localhost:8055', // NUXT_DIRECTUS_URL
    directusToken: '', //                    NUXT_DIRECTUS_TOKEN (server only — never exposed to the browser)
    revalidateSecret: '', //                 NUXT_REVALIDATE_SECRET
    public: {
      assetsBase: '', //                     NUXT_PUBLIC_ASSETS_BASE (empty = this site's /assets proxy; or a CDN in front of it)
      siteUrl: 'http://localhost:3000', //    NUXT_PUBLIC_SITE_URL
      siteName: 'SWIN VIBES',
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#213547' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;700;800&display=swap' },
        { rel: 'alternate', type: 'application/rss+xml', title: 'SWIN VIBES', href: '/feed.xml' },
      ],
    },
  },

  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Frame-Options': 'SAMEORIGIN',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      },
    },
    '/': { swr: CACHE },
    '/so': { swr: CACHE },
    '/so/**': { swr: CACHE },
    '/chu-de/**': { swr: CACHE },
    '/sitemap.xml': { swr: CACHE },
    '/feed.xml': { swr: CACHE },
    '/tim-kiem': { cache: false },
    '/api/revalidate': { cache: false },
  },
});
