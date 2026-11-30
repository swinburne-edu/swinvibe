<template>
	<private-view :title="pageTitle">
		<template #title-outer:prepend>
			<v-button class="header-icon" rounded disabled icon secondary>
				<v-icon name="dashboard_customize" />
			</v-button>
		</template>

		<template #navigation>
			<nav class="sv-nav" aria-label="Danh sách số báo">
				<p class="sv-nav-title">Số báo</p>
				<router-link
					v-for="i in issues"
					:key="i.id"
					:to="`/issue-builder/${i.id}`"
					class="sv-nav-item"
					:class="{ active: String(i.id) === String(id) }"
				>
					<span class="sv-dot" :style="{ background: issueColor(i.status) }" />
					Số {{ pad(i.number) }} · {{ i.month_label || '—' }}
				</router-link>
				<p v-if="!issues.length && !loadingIssues" class="sv-muted">Chưa có số báo.</p>
			</nav>
		</template>

		<template #actions>
			<template v-if="issue">
				<v-button secondary :loading="checking" @click="runCheck" v-tooltip.bottom="'Kiểm tra trước xuất bản'">
					<v-icon name="fact_check" left /> Kiểm tra
				</v-button>
				<v-button v-if="issue.pdf_file" secondary :loading="importing" @click="importPdf" v-tooltip.bottom="'Tạo bài nháp cho các trang còn trống từ PDF'">
					<v-icon name="upload_file" left /> Nhập từ PDF
				</v-button>
				<v-button secondary @click="openPreview(`/swinvibes/preview/issues/${issue.id}`)" v-tooltip.bottom="'Xem trước số báo'">
					<v-icon name="visibility" left /> Xem trước
				</v-button>
				<v-button v-if="nextStatus" :loading="changingStatus" @click="changeStatus(nextStatus.value)">
					<v-icon :name="nextStatus.icon" left /> {{ nextStatus.label }}
				</v-button>
			</template>
		</template>

		<div class="sv-wrap">
			<v-notice v-if="!id" type="info">Chọn một số báo ở cột bên trái để dựng trang.</v-notice>
			<div v-else-if="loading" class="sv-center"><v-progress-circular indeterminate /></div>
			<v-notice v-else-if="loadError" type="danger">{{ loadError }}</v-notice>

			<template v-else-if="issue">
				<header class="sv-head">
					<div>
						<p class="sv-kicker">Số {{ pad(issue.number) }} · {{ issue.month_label }}</p>
						<h2 class="sv-title">{{ issue.title }}</h2>
						<p class="sv-muted">
							Trạng thái: <b :style="{ color: issueColor(issue.status) }">{{ ISSUE_STATUS[issue.status] || issue.status }}</b>
							· {{ pageCount }} trang · {{ placedCount }}/{{ pageCount }} trang có bài · {{ approvedCount }} bài đã duyệt
							· Flipbook: {{ FLIPBOOK[issue.flipbook_status] || '—' }}
						</p>
					</div>
					<div class="sv-progress" role="img" :aria-label="`${approvedCount} trên ${pageCount} trang đã duyệt`">
						<div class="sv-progress-bar" :style="{ width: progressPct + '%' }" />
					</div>
				</header>

				<v-notice v-if="message" :type="message.type" class="sv-msg">
					<span style="white-space: pre-line">{{ message.text }}</span>
				</v-notice>

				<section v-if="report" class="sv-report" aria-live="polite">
					<v-notice v-if="report.ok && !report.warnings.length" type="success">Số báo đã đạt kiểm tra trước xuất bản.</v-notice>
					<v-notice v-else-if="report.ok" type="info">Không có lỗi chặn xuất bản. {{ report.warnings.length }} cảnh báo:</v-notice>
					<v-notice v-else type="danger">{{ report.errors.length }} lỗi cần sửa trước khi chuyển sang Sẵn sàng:</v-notice>
					<ul class="sv-report-list">
						<li v-for="(e, n) in report.errors" :key="'e' + n" class="err">
							<v-icon name="error" small /> {{ e.message }}
							<a v-if="e.articleId" href="#" @click.prevent="openArticle(e.articleId)">Mở bài</a>
						</li>
						<li v-for="(w, n) in report.warnings" :key="'w' + n" class="warn"><v-icon name="warning" small /> {{ w.message }}</li>
					</ul>
				</section>

				<section v-if="unplaced.length" class="sv-unplaced" @dragover.prevent @drop="onDrop(null)">
					<p class="sv-section-title">Chưa xếp trang ({{ unplaced.length }}) — kéo thả vào ô trang</p>
					<div class="sv-unplaced-list">
						<article-card v-for="a in unplaced" :key="a.id" :a="a" />
					</div>
				</section>

				<p class="sv-section-title">Bảng trang <span class="sv-muted">— kéo thẻ bài để đổi trang (thả vào ô đã có bài sẽ hoán đổi)</span></p>
				<ol class="sv-grid">
					<li
						v-for="pos in pageCount"
						:key="pos"
						class="sv-slot"
						:class="{ over: dragOver === pos, bad: errorPositions.has(pos), empty: !slots[pos] }"
						@dragover.prevent="dragOver = pos"
						@dragleave="dragOver = dragOver === pos ? null : dragOver"
						@drop="onDrop(pos)"
					>
						<div class="sv-slot-head">
							<span class="sv-page">Trang {{ pad(pos) }}</span>
							<span v-if="slots[pos] && slots[pos].length > 1" class="sv-conflict">{{ slots[pos].length }} bài trùng</span>
						</div>
						<img v-if="thumbFor(pos)" class="sv-thumb" :src="thumbFor(pos)" :alt="`Trang ${pos} trong PDF`" loading="lazy" />
						<template v-if="slots[pos]">
							<article-card v-for="a in slots[pos]" :key="a.id" :a="a" />
						</template>
						<button v-else type="button" class="sv-add" :disabled="adding === pos" @click="addArticle(pos)">
							<v-icon name="add" /> Thêm bài cho trang {{ pos }}
						</button>
					</li>
				</ol>
				<div class="sv-footer-actions">
					<v-button secondary small @click="setPageCount(pageCount + 1)"><v-icon name="add" left /> Thêm 1 trang</v-button>
					<v-button secondary small :disabled="pageCount <= maxPosition" @click="setPageCount(pageCount - 1)"><v-icon name="remove" left /> Bớt 1 trang</v-button>
				</div>
			</template>
		</div>
	</private-view>
</template>

<script setup>
import { computed, defineComponent, h, ref, resolveComponent, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useApi } from '@directus/extensions-sdk';

const props = defineProps({ id: { type: [String, Number], default: null } });
const api = useApi();
const router = useRouter();

const ISSUE_STATUS = { planning: 'Lên kế hoạch', in_production: 'Đang làm', ready: 'Sẵn sàng', published: 'Đã xuất bản', archived: 'Lưu trữ' };
const ARTICLE_STATUS = { draft: 'Nháp', in_review: 'Chờ duyệt', changes_requested: 'Yêu cầu sửa', approved: 'Đã duyệt', published: 'Đã xuất bản', archived: 'Lưu trữ' };
const STATUS_COLOR = { draft: '#8a96a0', in_review: '#d38b00', changes_requested: '#C83447', approved: '#2e7d32', published: '#213547', archived: '#bbb' };
const FLIPBOOK = { none: 'chưa có', processing: 'đang xử lý…', done: 'đã có', error: 'lỗi' };

const issues = ref([]);
const loadingIssues = ref(false);
const issue = ref(null);
const articles = ref([]);
const loading = ref(false);
const loadError = ref(null);
const report = ref(null);
const checking = ref(false);
const changingStatus = ref(false);
const message = ref(null);
const dragId = ref(null);
const dragOver = ref(null);
const adding = ref(null);
const importing = ref(false);

const pad = (n) => String(n ?? '').padStart(2, '0');
const issueColor = (s) => ({ planning: '#8a96a0', in_production: '#d38b00', ready: '#2e7d32', published: '#213547', archived: '#bbb' })[s] || '#8a96a0';
const errMsg = (e) => e?.response?.data?.errors?.map((x) => x.message).join('\n') || e?.message || 'Lỗi không xác định';

const active = computed(() => articles.value.filter((a) => a.status !== 'archived'));
const maxPosition = computed(() => Math.max(0, ...active.value.map((a) => a.position || 0)));
const pageCount = computed(() => Math.max(issue.value?.page_count || 0, maxPosition.value, 1));
const slots = computed(() => {
	const m = {};
	for (const a of active.value) if (a.position) (m[a.position] ||= []).push(a);
	return m;
});
const unplaced = computed(() => active.value.filter((a) => !a.position));
const placedCount = computed(() => Object.keys(slots.value).filter((p) => p <= pageCount.value).length);
const approvedCount = computed(() => active.value.filter((a) => ['approved', 'published'].includes(a.status)).length);
const progressPct = computed(() => Math.round((approvedCount.value / pageCount.value) * 100));
const errorPositions = computed(() => new Set((report.value?.errors || []).map((e) => e.position).filter(Boolean)));
const pageTitle = computed(() => (issue.value ? `Dựng số ${pad(issue.value.number)}` : 'Dựng số báo'));
const nextStatus = computed(() => ({
	planning: { value: 'in_production', label: 'Bắt đầu làm', icon: 'play_arrow' },
	in_production: { value: 'ready', label: 'Chuyển sang Sẵn sàng', icon: 'task_alt' },
	ready: { value: 'published', label: 'Xuất bản số', icon: 'public' },
})[issue.value?.status] || null);

function thumbFor(pos) {
	const pages = issue.value?.flipbook_pages;
	const p = Array.isArray(pages) ? pages.find((x) => x.page === pos) : null;
	return p?.thumb ? `/assets/${p.thumb}?key=thumb` : null;
}

async function loadIssues() {
	loadingIssues.value = true;
	try {
		const { data } = await api.get('/items/issues', { params: { fields: ['id', 'number', 'month_label', 'status'], sort: ['-number'], limit: -1 } });
		issues.value = data.data;
	} finally {
		loadingIssues.value = false;
	}
}

async function load() {
	if (!props.id) return;
	loading.value = true;
	loadError.value = null;
	try {
		const [i, a] = await Promise.all([
			api.get(`/items/issues/${props.id}`, { params: { fields: ['id', 'number', 'title', 'month_label', 'status', 'page_count', 'flipbook_status', 'flipbook_pages', 'pdf_file'] } }),
			api.get('/items/articles', { params: { filter: { issue_id: { _eq: props.id } }, fields: ['id', 'title', 'kicker', 'section_label', 'status', 'position', 'hero_image', 'layout'], sort: ['position', 'id'], limit: -1 } }),
		]);
		issue.value = i.data.data;
		articles.value = a.data.data;
	} catch (e) {
		loadError.value = errMsg(e);
	} finally {
		loading.value = false;
	}
}

async function moveArticle(articleId, toPos) {
	const src = articles.value.find((a) => a.id === articleId);
	if (!src || src.position === toPos) return;
	const changes = [{ id: src.id, position: toPos }];
	if (toPos && slots.value[toPos]?.length === 1) changes.push({ id: slots.value[toPos][0].id, position: src.position ?? null });
	const snapshot = articles.value.map((a) => ({ ...a }));
	for (const c of changes) articles.value.find((a) => a.id === c.id).position = c.position; // optimistic
	try {
		await api.post(`/swinvibes/issues/${issue.value.id}/reorder`, { positions: changes });
		message.value = { type: 'success', text: toPos ? `Đã chuyển "${src.title}" sang trang ${toPos}.` : `Đã bỏ xếp trang "${src.title}".` };
		report.value = null;
	} catch (e) {
		articles.value = snapshot;
		message.value = { type: 'danger', text: `Không đổi được trang: ${errMsg(e)}` };
	}
}

function onDrop(pos) {
	dragOver.value = null;
	if (dragId.value != null) moveArticle(dragId.value, pos);
	dragId.value = null;
}

async function addArticle(pos) {
	adding.value = pos;
	try {
		const { data } = await api.post('/items/articles', { issue_id: issue.value.id, position: pos, title: `Bài trang ${pos}`, status: 'draft' });
		router.push(`/content/articles/${data.data.id}`);
	} catch (e) {
		message.value = { type: 'danger', text: `Không tạo được bài: ${errMsg(e)}` };
	} finally {
		adding.value = null;
	}
}

async function setPageCount(n) {
	if (n < 1) return;
	try {
		await api.patch(`/items/issues/${issue.value.id}`, { page_count: n });
		issue.value.page_count = n;
	} catch (e) {
		message.value = { type: 'danger', text: errMsg(e) };
	}
}

async function runCheck() {
	checking.value = true;
	try {
		const { data } = await api.get(`/swinvibes/issues/${issue.value.id}/readiness`);
		report.value = data.data;
	} catch (e) {
		message.value = { type: 'danger', text: errMsg(e) };
	} finally {
		checking.value = false;
	}
}

async function changeStatus(status) {
	changingStatus.value = true;
	message.value = null;
	try {
		await api.patch(`/items/issues/${issue.value.id}`, { status });
		message.value = { type: 'success', text: `Đã chuyển số sang "${ISSUE_STATUS[status]}".` };
		await Promise.all([load(), loadIssues()]);
	} catch (e) {
		message.value = { type: 'danger', text: errMsg(e) };
		if (status === 'ready' || status === 'published') runCheck();
	} finally {
		changingStatus.value = false;
	}
}

async function importPdf() {
	const empty = pageCount.value - placedCount.value;
	if (!window.confirm(`Phân tích PDF và tạo bài NHÁP cho các trang còn trống (khoảng ${empty} trang)?
Các trang đã có bài sẽ được giữ nguyên.`)) return;
	importing.value = true;
	message.value = { type: 'info', text: 'Đang phân tích PDF và tạo bài… (có thể mất 20–40 giây)' };
	try {
		const { data } = await api.post(`/swinvibes/issues/${issue.value.id}/import-pdf`, { mode: 'empty' });
		const r = data.data;
		const lines = [`Đã tạo ${r.created.length} bài nháp từ ${r.pages} trang PDF. Bỏ qua ${r.skipped.length} trang đã có bài.`];
		if (r.warnings.length) lines.push(...r.warnings.slice(0, 5).map((w) => `• ${w}`));
		message.value = { type: r.created.length ? 'success' : 'info', text: lines.join('\n') };
		report.value = null;
		await load();
	} catch (e) {
		message.value = { type: 'danger', text: `Nhập PDF thất bại: ${errMsg(e)}` };
	} finally {
		importing.value = false;
	}
}

const openArticle = (id) => router.push(`/content/articles/${id}`);
const openPreview = (url) => window.open(url, '_blank', 'noopener');

// Inline card component (uses Directus global components)
const ArticleCard = defineComponent({
	props: { a: { type: Object, required: true } },
	setup(p) {
		return () => {
			const VIcon = resolveComponent('v-icon');
			const a = p.a;
			return h('div', {
				class: 'sv-card', draggable: 'true', tabindex: 0, role: 'group', 'aria-label': `Bài ${a.title}`,
				onDragstart: (ev) => { dragId.value = a.id; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', String(a.id)); },
				onDragend: () => { dragOver.value = null; },
			}, [
				h('div', { class: 'sv-card-top' }, [
					h('span', { class: 'sv-badge', style: { background: STATUS_COLOR[a.status] } }, ARTICLE_STATUS[a.status] || a.status),
					h('span', { class: 'sv-card-actions' }, [
						h('button', { type: 'button', class: 'sv-icon-btn', title: 'Xem trước', 'aria-label': `Xem trước ${a.title}`, onClick: () => openPreview(`/swinvibes/preview/articles/${a.id}`) }, [h(VIcon, { name: 'visibility', small: true })]),
						h('button', { type: 'button', class: 'sv-icon-btn', title: 'Sửa bài', 'aria-label': `Sửa ${a.title}`, onClick: () => openArticle(a.id) }, [h(VIcon, { name: 'edit', small: true })]),
					]),
				]),
				a.kicker ? h('p', { class: 'sv-card-kicker' }, a.kicker) : null,
				h('p', { class: 'sv-card-title' }, a.title),
				h('label', { class: 'sv-move' }, [
					'Trang: ',
					h('select', {
						value: a.position ?? '',
						'aria-label': `Chuyển "${a.title}" sang trang`,
						onChange: (ev) => moveArticle(a.id, ev.target.value ? Number(ev.target.value) : null),
					}, [h('option', { value: '' }, '—'), ...Array.from({ length: pageCount.value }, (_, n) => h('option', { value: n + 1 }, String(n + 1)))]),
				]),
			]);
		};
	},
});

watch(() => props.id, () => { report.value = null; message.value = null; load(); }, { immediate: true });
loadIssues();
</script>

<style scoped>
.sv-wrap { padding: var(--content-padding); padding-top: 0; padding-bottom: var(--content-padding-bottom); }
.sv-center { display: flex; justify-content: center; padding: 60px; }
.sv-nav { padding: 12px; }
.sv-nav-title { font-weight: 700; margin: 8px 8px 12px; color: var(--theme--foreground-subdued); text-transform: uppercase; font-size: 12px; letter-spacing: .08em; }
.sv-nav-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: var(--theme--border-radius); color: var(--theme--foreground); text-decoration: none; }
.sv-nav-item:hover, .sv-nav-item.active { background: var(--theme--navigation--list--background-hover, var(--theme--background-accent)); }
.sv-nav-item.active { font-weight: 700; }
.sv-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.sv-muted { color: var(--theme--foreground-subdued); font-size: 13px; }
.sv-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-bottom: 16px; flex-wrap: wrap; }
.sv-kicker { color: #C83447; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; font-size: 12px; margin: 0; }
.sv-title { font-size: 26px; font-weight: 800; color: var(--theme--foreground-accent, #213547); margin: 4px 0 6px; line-height: 1.2; }
.sv-progress { width: 220px; height: 8px; background: var(--theme--background-accent); border-radius: 4px; overflow: hidden; }
.sv-progress-bar { height: 100%; background: #2e7d32; transition: width .3s; }
.sv-msg, .sv-report { margin-bottom: 16px; }
.sv-report-list { margin: 8px 0 0; padding-left: 4px; list-style: none; font-size: 14px; }
.sv-report-list li { margin: 4px 0; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.sv-report-list .err { color: var(--theme--danger); }
.sv-report-list .warn { color: var(--theme--warning); }
.sv-report-list a { color: var(--theme--primary); margin-left: 6px; }
.sv-section-title { font-weight: 700; margin: 20px 0 10px; }
.sv-unplaced { border: 2px dashed var(--theme--border-color); border-radius: var(--theme--border-radius); padding: 12px; }
.sv-unplaced-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
.sv-grid { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; }
.sv-slot { border: 1px solid var(--theme--border-color); border-radius: var(--theme--border-radius); background: var(--theme--background-subdued); padding: 10px; min-height: 180px; display: flex; flex-direction: column; gap: 8px; transition: box-shadow .15s, border-color .15s; }
.sv-slot.over { border-color: var(--theme--primary); box-shadow: 0 0 0 2px var(--theme--primary); }
.sv-slot.bad { border-color: var(--theme--danger); }
.sv-slot-head { display: flex; justify-content: space-between; align-items: center; }
.sv-page { font-weight: 800; color: #213547; font-size: 13px; letter-spacing: .05em; }
.sv-conflict { background: var(--theme--danger); color: #fff; font-size: 11px; padding: 1px 6px; border-radius: 10px; }
.sv-thumb { width: 100%; aspect-ratio: 210 / 297; object-fit: cover; border-radius: 3px; box-shadow: 0 1px 3px rgba(0,0,0,.2); background: #fff; }
.sv-add { margin-top: auto; border: 1px dashed var(--theme--border-color); background: transparent; border-radius: var(--theme--border-radius); padding: 14px 8px; cursor: pointer; color: var(--theme--foreground-subdued); display: flex; gap: 6px; align-items: center; justify-content: center; }
.sv-add:hover, .sv-add:focus-visible { color: var(--theme--primary); border-color: var(--theme--primary); }
.sv-footer-actions { display: flex; gap: 8px; margin-top: 16px; }
:deep(.sv-card) { background: var(--theme--background); border: 1px solid var(--theme--border-color); border-radius: var(--theme--border-radius); padding: 8px 10px; cursor: grab; }
:deep(.sv-card:focus-visible) { outline: 2px solid var(--theme--primary); }
:deep(.sv-card-top) { display: flex; justify-content: space-between; align-items: center; }
:deep(.sv-badge) { color: #fff; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 10px; }
:deep(.sv-card-actions) { display: flex; gap: 2px; }
:deep(.sv-icon-btn) { background: none; border: 0; cursor: pointer; color: var(--theme--foreground-subdued); padding: 2px; border-radius: 4px; }
:deep(.sv-icon-btn:hover), :deep(.sv-icon-btn:focus-visible) { color: var(--theme--primary); }
:deep(.sv-card-kicker) { margin: 6px 0 0; color: #C83447; font-size: 10.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
:deep(.sv-card-title) { margin: 2px 0 6px; font-weight: 700; line-height: 1.3; }
:deep(.sv-move) { font-size: 12px; color: var(--theme--foreground-subdued); }
:deep(.sv-move select) { margin-left: 4px; background: var(--theme--background-subdued); color: var(--theme--foreground); border: 1px solid var(--theme--border-color); border-radius: 4px; padding: 1px 4px; }
</style>
