<script setup lang="ts">
// Renders CMS content blocks. Rich text is sanitized server-side (server/utils/cms.ts) before reaching v-html.
defineProps<{ blocks: any[]; settings?: any }>();
const asset = useAsset();
const GALLERY: Record<string, string> = { '2-up': 'g2', '3-up': 'g3', strip: 'strip' };
const galleryClass = (l: string) => GALLERY[l] ?? 'g2';
const fileOf = (g: any) => g?.directus_files_id ?? g;
const safeUrl = (u: string) => (/^https?:\/\//.test(u ?? '') ? u : '#');
</script>
<template>
  <template v-for="(b, i) in blocks" :key="i">
    <section v-if="b.collection === 'block_section'" class="blk">
      <h3 v-if="b.item.subhead" class="sub">{{ b.item.subhead }}</h3>
      <div class="body" v-html="b.item.body" />
    </section>

    <section v-else-if="b.collection === 'block_two_columns'" class="cols">
      <div>
        <h3 v-if="b.item.left_subhead" class="sub">{{ b.item.left_subhead }}</h3>
        <div class="body" v-html="b.item.left_body" />
      </div>
      <div>
        <h3 v-if="b.item.right_subhead" class="sub">{{ b.item.right_subhead }}</h3>
        <div class="body" v-html="b.item.right_body" />
      </div>
    </section>

    <figure v-else-if="b.collection === 'block_image' && b.item.file" class="fig" :class="{ half: b.item.size === 'half' }">
      <img :src="asset(b.item.file, 'content')" :alt="b.item.file.description || b.item.caption || ''" loading="lazy" />
      <figcaption v-if="b.item.caption || b.item.credit" class="cap">{{ b.item.caption }}<template v-if="b.item.credit"> · {{ b.item.credit }}</template></figcaption>
    </figure>

    <figure v-else-if="b.collection === 'block_gallery'" class="gallery" :class="galleryClass(b.item.layout)">
      <img v-for="(g, k) in b.item.images" :key="k" :src="asset(fileOf(g), 'card')" :alt="fileOf(g)?.description || ''" loading="lazy" width="800" height="533" />
      <figcaption v-if="b.item.caption" class="cap">{{ b.item.caption }}</figcaption>
    </figure>

    <aside v-else-if="b.collection === 'block_callout'" class="callout" :class="b.item.style">
      <span v-if="b.item.label" class="lbl">{{ b.item.label }} /</span> {{ b.item.text }}
    </aside>

    <blockquote v-else-if="b.collection === 'block_pull_quote'" class="quote">
      {{ b.item.text }}<small v-if="b.item.attribution">— {{ b.item.attribution }}</small>
    </blockquote>

    <section v-else-if="b.collection === 'block_list'" class="list">
      <h3 v-if="b.item.title" class="sub">{{ b.item.title }}</h3>
      <ul><li v-for="(x, k) in b.item.items" :key="k"><b>{{ x.label }}</b><template v-if="x.detail">: {{ x.detail }}</template></li></ul>
    </section>

    <div v-else-if="b.collection === 'block_event'" class="event">
      <b>{{ b.item.name }}</b><template v-if="b.item.event_date"> · {{ b.item.event_date }}</template><template v-if="b.item.location"> · {{ b.item.location }}</template>
      <p v-if="b.item.description">{{ b.item.description }}</p>
    </div>

    <p v-else-if="b.collection === 'block_embed'" class="embed">
      <a :href="safeUrl(b.item.url)" target="_blank" rel="noopener noreferrer">▶ Xem video<template v-if="b.item.caption">: {{ b.item.caption }}</template></a>
    </p>

    <section v-else-if="b.collection === 'block_contact'" class="contact">
      <h3>{{ b.item.heading || 'Editorial & contact' }}</h3>
      <p v-if="b.item.note">{{ b.item.note }}</p>
      <template v-if="settings">
        <p v-if="settings.official_website">Website: {{ settings.official_website }}</p>
        <p v-if="settings.hotline">Hotline: {{ settings.hotline }}</p>
        <p v-for="c in settings.campuses || []" :key="c.city"><b>{{ c.city }}:</b> {{ c.address }}</p>
      </template>
    </section>
  </template>
</template>
<style scoped>
.sub { font-size: 14px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 8px; }
.body { font-size: 17px; line-height: 1.75; }
.body :deep(p) { margin: 0 0 12px; }
.body :deep(a) { color: var(--red); }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin: 28px 0; }
@media (max-width: 720px) { .cols { grid-template-columns: 1fr; gap: 20px; } }
.fig { margin: 24px 0; }
.fig.half { max-width: 50%; }
.cap { margin-top: 8px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); grid-column: 1 / -1; }
.gallery { display: grid; gap: 12px; margin: 0 0 24px; }
.gallery img { width: 100%; height: 100%; object-fit: cover; aspect-ratio: 3 / 2; }
.g2 { grid-template-columns: 1fr 1fr; } .g3 { grid-template-columns: repeat(3, 1fr); } .strip { grid-template-columns: repeat(4, 1fr); }
@media (max-width: 560px) { .g3, .strip { grid-template-columns: 1fr 1fr; } }
.callout { margin: 28px 0; padding: 20px 24px; background: var(--box); font-weight: 700; color: var(--navy); line-height: 1.6; }
.callout.box { background: var(--card); }
.lbl { text-transform: uppercase; letter-spacing: .06em; }
.quote { margin: 32px 0; padding: 22px 26px; background: var(--box); border-left: 4px solid var(--red); font-size: 20px; font-weight: 700; color: var(--navy); line-height: 1.5; }
.quote small { display: block; margin-top: 8px; font-size: 14px; font-weight: 500; color: var(--muted); }
.list { margin: 28px 0; padding: 18px 24px; background: var(--card); }
.list li { margin: 6px 0; }
.event { margin: 18px 0; padding-left: 14px; border-left: 3px solid var(--red); }
.embed a { color: var(--red); font-weight: 700; }
.contact { margin: 28px 0; padding: 24px; background: var(--box); }
.contact p { margin: 4px 0; font-size: 15px; }
</style>
