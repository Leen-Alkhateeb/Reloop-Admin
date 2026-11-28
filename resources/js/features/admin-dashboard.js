const root = document.querySelector('[data-admin-module]');
const configEl = document.getElementById('admin-api-config');

if (root && configEl) {
    const { labels, paths } = JSON.parse(configEl.textContent);
    const moduleName = root.dataset.adminModule;
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content ?? '';
    const lang = document.documentElement.lang || 'en';
    const state = { page: 1, salesPage: 1, categories: null, items: new Map() };
    const $ = (selector) => root.querySelector(selector);
    const message = $('[data-admin-message]');

    // ───────────── 1) أدوات عامة ─────────────

    const esc = (value) => String(value ?? '')
        .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

    const showMessage = (target, text, isError = false) => {
        if (!target) return;
        target.textContent = text ?? '';
        target.className = text
            ? `rounded-xl border px-4 py-3 text-sm ${isError ? 'border-red-200 bg-red-50 text-red-800' : 'border-lime-200 bg-lime-50 text-lime-900'}`
            : '';
        target.setAttribute('role', isError ? 'alert' : 'status');
    };

    const request = async (url, method = 'GET', body = null) => {
        const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': csrfToken };
        const options = { method, headers, credentials: 'same-origin' };
        if (body !== null) {
            headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(body);
        }

        const response = await fetch(url, options);
        let payload;
        try { payload = await response.json(); } catch { throw new Error(labels.invalid_response); }

        if (!response.ok) {
            const error = new Error(payload.message || labels.request_failed);
            error.status = response.status;
            error.errors = payload.errors || {};
            throw error;
        }
        return payload;
    };

    // يرسل طلب (حفظ/حذف/تعديل) ويتعامل مع الزر والرسائل والأخطاء في مكان واحد
    const send = async ({ button, url, method, body, box = message, errorsBox, text, onSuccess }) => {
        if (button) button.disabled = true;
        if (errorsBox) errorsBox.textContent = '';
        try {
            const payload = await request(url, method, body);
            showMessage(box, text ? text(payload) : payload.message);
            await onSuccess?.(payload);
        } catch (error) {
            if (errorsBox) errorsBox.textContent = Object.values(error.errors || {}).flat().join(' ') || error.message;
            showMessage(box, error.message || labels.request_failed, true);
        } finally {
            if (button) button.disabled = false;
        }
    };

    const idUrl = (template, id) => template.replace('__id__', encodeURIComponent(id));
    const reload = () => loadCollection(state.page, false);

    const statusText = (v) => labels.statuses?.[v] || v || '—';
    const conditionText = (v) => labels.conditions?.[v] || v || '—';
    const formatDate = (v) => v ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(v)) : '—';
    const formatMoney = (v) => new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v || 0));

    // ───────────── 2) عناصر واجهة صغيرة ─────────────

    const card = (content) => `<article class="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">${content}</article>`;
    const head = (left, right = '') => `<div class="flex items-start justify-between gap-3"><div class="min-w-0">${left}</div>${right}</div>`;
    const pill = (text, cls = 'bg-zinc-100') => `<span class="rounded-full px-2.5 py-1 text-xs font-bold ${cls}">${esc(text)}</span>`;
    const activeBadge = (on) => pill(on ? labels.active : labels.inactive, on ? 'bg-lime-100 text-lime-900' : 'bg-zinc-100 text-zinc-600');
    const button = (attrs, text, cls = '') => `<button type="button" class="rounded-lg border px-3 py-1.5 text-sm font-semibold ${cls}" ${attrs}>${esc(text)}</button>`;
    const actions = (item) => `<div class="mt-4 flex gap-2">${button(`data-admin-action="edit" data-id="${item.id}"`, labels.edit)}${button(`data-admin-action="delete" data-id="${item.id}"`, labels.delete, 'text-red-700')}</div>`;
    const empty = () => `<div class="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center text-zinc-500 sm:col-span-2">${esc(labels.no_results)}</div>`;
    const input = (name, value, placeholder, extra = '', cls = '') => `<input name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" class="rounded-xl border-zinc-300 ${cls}" ${extra}>`;

    // قائمة خيارات: values مصفوفة قيم، label دالة لعرض الاسم
    const options = (values, selected, label = (v) => v) =>
        values.map((v) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${esc(label(v))}</option>`).join('');

    const showSkeletons = (target, count = 4) => {
        const one = '<article class="animate-pulse rounded-2xl border border-zinc-200 bg-white p-5"><div class="h-4 w-2/5 rounded bg-zinc-200"></div><div class="mt-4 h-3 w-full rounded bg-zinc-100"></div><div class="mt-2 h-3 w-3/4 rounded bg-zinc-100"></div><div class="mt-6 h-9 w-28 rounded-lg bg-zinc-200"></div></article>';
        target.innerHTML = one.repeat(count);
        target.setAttribute('aria-busy', 'true');
    };

    const showErrorPanel = (target, error, retry = 'main') => {
        target.innerHTML = `<div class="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900"><p class="font-semibold">${esc(error.message || labels.load_failed)}</p><button type="button" class="mt-3 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold" data-admin-retry="${esc(retry)}">${esc(labels.retry)}</button></div>`;
        target.setAttribute('aria-busy', 'false');
    };

    const pagerMarkup = (meta, target = 'main') => {
        if (!meta || meta.last_page <= 1) return '';
        const btn = (page, text, disabled) => `<button type="button" class="rounded-lg border px-3 py-2 text-sm disabled:opacity-40" data-admin-page="${page}" data-admin-pager="${target}" ${disabled ? 'disabled' : ''}>${esc(text)}</button>`;
        return btn(Math.max(1, meta.current_page - 1), labels.previous, meta.current_page <= 1)
            + `<span class="text-sm text-zinc-600">${esc(labels.page)} ${meta.current_page} / ${meta.last_page} · ${meta.total}</span>`
            + btn(Math.min(meta.last_page, meta.current_page + 1), labels.next, meta.current_page >= meta.last_page);
    };

    const setPager = (selector, meta, target) => {
        const el = $(selector);
        if (el) el.innerHTML = pagerMarkup(meta, target);
    };

    // ───────────── 3) حقول نماذج الإضافة/التعديل ─────────────

    const text = (name, label, extra = {}) => ({ name, label, type: 'text', ...extra });
    const num = (name, label, extra = {}) => ({ name, label, type: 'number', ...extra });
    const area = (name, label) => ({ name, label, type: 'textarea' });
    const check = (name, label) => ({ name, label, type: 'checkbox' });

    const FIELDS = {
        categories: [
            text('name_en', labels.english_name, { required: true }),
            text('name_ar', labels.arabic_name, { required: true }),
            text('slug', labels.slug, { required: true }),
            text('icon', labels.icon),
            num('base_points', labels.base_points, { min: 0, required: true }),
            check('is_active', labels.active),
        ],
        listings: [
            { name: 'category_id', label: labels.category, type: 'category', required: true },
            num('seller_id', labels.seller_id, { min: 1, createOnly: true }),
            text('name_en', labels.english_name, { required: true }),
            text('name_ar', labels.arabic_name, { required: true }),
            text('slug', labels.slug, { required: true }),
            area('description', labels.description),
            area('description_ar', labels.arabic_description),
            num('price', labels.price, { min: 0, step: '0.01', required: true }),
            { name: 'grade', label: labels.grade, type: 'grade', required: true },
            { name: 'condition', label: labels.condition, type: 'product-condition', required: true },
            num('stock', labels.stock, { min: 0, required: true }),
            { name: 'status', label: labels.status, type: 'listing-status', required: true },
        ],
        hubs: [
            text('name', labels.name, { required: true }),
            text('city', labels.city, { required: true }),
            text('address', labels.address, { required: true }),
            text('phone', labels.phone),
            text('working_hours', labels.opening_hours),
            num('latitude', labels.latitude, { min: -90, max: 90, step: '0.0000001' }),
            num('longitude', labels.longitude, { min: -180, max: 180, step: '0.0000001' }),
            check('is_verified', labels.verified_hub),
            check('is_demo', labels.development_sample),
            check('is_active', labels.active),
        ],
        rewards: [
            text('name', labels.english_name, { required: true }),
            text('name_ar', labels.arabic_name),
            area('description', labels.description),
            area('description_ar', labels.arabic_description),
            num('points_cost', labels.points_cost, { min: 1, required: true }),
            num('stock', labels.stock, { min: 0 }),
            check('is_active', labels.active),
        ],
    };

    const selectOptions = (field, item) => {
        if (field.type === 'category') {
            const all = `<option value="">${esc(labels.all_categories)}</option>`;
            return all + (state.categories || []).map((c) =>
                `<option value="${c.id}" ${String(c.id) === String(item?.category_id ?? '') ? 'selected' : ''}>${esc(c.localized_name)}</option>`).join('');
        }
        if (field.type === 'grade') return options(['A', 'B', 'C', 'D'], item?.grade ?? 'B');
        if (field.type === 'product-condition') {
            return options(['new', 'excellent', 'good', 'fair', 'poor'], item?.condition ?? 'good', conditionText);
        }
        return options(['draft', 'available', 'sold_out'], item?.status ?? 'draft', statusText);
    };

    const SELECT_TYPES = ['category', 'grade', 'product-condition', 'listing-status'];

    const renderField = (field, item) => {
        if (field.createOnly && item) return '';
        const value = item?.[field.name] ?? (field.name === 'is_active' ? true : '');
        const label = esc(field.label);
        const id = `admin-field-${field.name}`;
        const inputClass = 'mt-1 w-full rounded-xl border-zinc-300';

        if (field.type === 'checkbox') {
            return `<label class="flex items-center gap-2 rounded-xl border border-zinc-200 p-3 text-sm font-semibold"><input id="${id}" type="checkbox" name="${field.name}" ${value ? 'checked' : ''}>${label}</label>`;
        }
        if (field.type === 'textarea') {
            return `<label class="block text-sm font-semibold sm:col-span-2" for="${id}">${label}<textarea id="${id}" name="${field.name}" rows="3" class="${inputClass}">${esc(value)}</textarea></label>`;
        }
        if (SELECT_TYPES.includes(field.type)) {
            return `<label class="block text-sm font-semibold" for="${id}">${label}<select id="${id}" name="${field.name}" ${field.required ? 'required' : ''} class="${inputClass}">${selectOptions(field, item)}</select></label>`;
        }
        const attrs = ['min', 'max', 'step'].filter((k) => field[k] !== undefined && field[k] !== '').map((k) => `${k}="${field[k]}"`).join(' ');
        return `<label class="block text-sm font-semibold" for="${id}">${label}<input id="${id}" name="${field.name}" type="${field.type}" value="${esc(value)}" ${attrs} ${field.required ? 'required' : ''} class="${inputClass}"></label>`;
    };

    const loadCategoryOptions = async () => {
        if (state.categories) return state.categories;
        const url = new URL(paths.categories.index);
        url.searchParams.set('per_page', '50');
        state.categories = (await request(url.toString())).data;

        const filter = $('[data-admin-filter="category_id"]');
        if (filter) {
            filter.innerHTML = `<option value="">${esc(labels.all_categories)}</option>`
                + state.categories.map((c) => `<option value="${c.id}">${esc(c.localized_name)}</option>`).join('');
        }
        return state.categories;
    };

    // ───────────── 4) نافذة الإضافة/التعديل ─────────────

    const openEditor = async (item = null) => {
        const dialog = $('[data-admin-dialog]');
        const form = dialog?.querySelector('[data-admin-editor]');
        if (!dialog || !form) return;
        try {
            if (moduleName === 'listings') await loadCategoryOptions();
            form.dataset.itemId = item?.id ?? '';
            form.querySelector('[data-admin-dialog-title]').textContent = item ? labels.edit : labels.create;
            form.querySelector('[data-admin-form-errors]').textContent = '';
            form.querySelector('[data-admin-form-fields]').innerHTML = (FIELDS[moduleName] || [])
                .map((field) => renderField(field, item)).join('');
            dialog.showModal();
        } catch (error) {
            showMessage(message, error.message || labels.load_failed, true);
        }
    };

    const readFormValue = (field, input) => {
        if (field.type === 'checkbox') return input.checked;
        if (field.type === 'number') return input.value === '' ? null : Number(input.value);
        return input.value;
    };

    const submitEditor = async (form) => {
        const id = form.dataset.itemId;
        const body = {};
        (FIELDS[moduleName] || []).filter((f) => !f.createOnly || !id).forEach((field) => {
            const input = form.elements.namedItem(field.name);
            if (input) body[field.name] = readFormValue(field, input);
        });

        const endpoint = paths[moduleName];
        const submitButton = form.querySelector('[data-admin-submit]');
        submitButton.textContent = labels.saving;
        await send({
            button: submitButton,
            url: id ? idUrl(endpoint.update, id) : endpoint.store,
            method: id ? 'PATCH' : 'POST',
            body,
            errorsBox: form.querySelector('[data-admin-form-errors]'),
            text: (payload) => payload.message || labels.request_failed,
            onSuccess: async () => {
                $('[data-admin-dialog]')?.close();
                await reload();
            },
        });
        submitButton.textContent = labels.save;
    };

    // ───────────── 5) شكل البطاقات لكل وحدة ─────────────

    const renderCategory = (i) => card(
        head(`<h2 class="truncate text-lg font-bold">${esc(i.localized_name)}</h2><p class="mt-1 text-sm text-zinc-500">${esc(i.slug)}</p>`, activeBadge(i.is_active))
        + `<p class="mt-4 text-sm text-zinc-600">${esc(labels.base_points)}: ${i.base_points} · ${esc(labels.listings)}: ${i.products_count} · ${esc(labels.inspections)}: ${i.submissions_count}</p>`
        + actions(i));

    const renderListing = (i) => card(
        head(`<h2 class="text-lg font-bold">${esc(i.localized_name)}</h2><p class="mt-1 text-sm text-zinc-500">${esc(i.category)} · ${esc(i.seller || `${labels.seller_id}: —`)}</p>`, pill(statusText(i.status)))
        + `<p class="mt-4 text-sm text-zinc-600">${esc(labels.price)}: ${formatMoney(i.price)} JOD · ${esc(labels.condition)}: ${esc(conditionText(i.condition))} · ${esc(labels.stock)}: ${i.stock}</p>`
        + `<p class="mt-1 text-xs text-zinc-500">${esc(labels.order)}: ${i.orders_count}</p>`
        + actions(i));

    const renderHub = (i) => card(
        head(
            `<h2 class="text-lg font-bold">${esc(i.name)}</h2><p class="mt-1 text-sm text-zinc-600">${esc(i.address)}, ${esc(i.city)}</p>`,
            `<div class="flex flex-wrap justify-end gap-1">${activeBadge(i.is_active)}${i.is_demo ? pill(labels.development_sample, 'bg-amber-100') : ''}${i.is_verified ? pill(labels.verified_hub, 'bg-lime-100') : ''}</div>`)
        + `<p class="mt-4 text-sm text-zinc-600">${esc(labels.opening_hours)}: ${esc(i.working_hours || '—')}</p>`
        + `<p class="mt-1 text-xs text-zinc-500">${esc(labels.latitude)}: ${esc(i.latitude || '—')} · ${esc(labels.longitude)}: ${esc(i.longitude || '—')}</p>`
        + actions(i));

    const renderReward = (i) => card(
        head(`<h2 class="text-lg font-bold">${esc(i.localized_name)}</h2>`, activeBadge(i.is_active))
        + `<p class="mt-2 text-sm text-zinc-600">${esc(i.localized_description || '—')}</p>`
        + `<p class="mt-3 text-sm font-semibold text-lime-800">${esc(labels.points_cost)}: ${i.points_cost} · ${esc(labels.stock)}: ${i.stock ?? '∞'}</p>`
        + actions(i));

    const renderInspection = (i) => {
        const ai = i.ai_analysis;
        const completed = Number(i.points_awarded) > 0;
        const statusSelect = `<select name="${completed ? 'status_display' : 'status'}" aria-label="${esc(labels.status)}" class="rounded-xl border-zinc-300" ${completed ? 'disabled' : ''}>${options(['pending_admin', 'approved', 'rejected'], completed ? 'approved' : i.status, statusText)}</select>`
            + (completed ? '<input type="hidden" name="status" value="approved">' : '');
        const aiLine = ai ? `<p class="mt-2 text-sm text-zinc-600">AI: ${esc(ai.detected_item || '—')} · ${esc(conditionText(ai.condition))} · ${esc(ai.confidence ?? '—')}% · ${esc(ai.model || '—')}</p>` : '';

        return card(
            `<div class="flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-lg font-bold">${esc(i.title)}</h2><p class="mt-1 text-sm text-zinc-600">${esc(labels.submitted_by)} ${esc(i.user?.name)} · ${esc(i.category?.name)} · ${esc(statusText(i.status))}</p>${aiLine}</div>`
            + `<a href="${esc(idUrl(paths.inspections.webShow, i.id))}" class="rounded-lg border px-3 py-2 text-sm font-semibold">${esc(labels.view_photos)} (${i.images_count})</a></div>`
            + `<form class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-review-id="${i.id}">`
            + statusSelect
            + `<select name="condition" aria-label="${esc(labels.condition)}" class="rounded-xl border-zinc-300">${options(['working', 'damaged', 'broken', 'unknown'], i.condition, conditionText)}</select>`
            + input('brand', i.brand, labels.brand)
            + input('model', i.model, labels.model)
            + input('device_type', i.device_type, labels.device_type)
            + input('estimated_value', i.estimated_value, labels.estimated_value, 'type="number" min="0" step="0.01"')
            + input('notes', i.rejection_reason, labels.review_notes, '', 'sm:col-span-2')
            + `<button type="submit" class="rounded-xl bg-gray-900 px-4 py-2 font-semibold text-white">${esc(labels.save_review)}</button></form>`);
    };

    const renderUser = (i) => card(
        head(
            `<h2 class="truncate text-lg font-bold">${esc(i.name)}</h2><p class="truncate text-sm text-zinc-600">${esc(i.email)}</p>${i.is_demo ? `<span class="mt-2 inline-flex rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold">${esc(labels.development_sample)}</span>` : ''}`,
            activeBadge(i.is_active))
        + `<div class="mt-4 flex flex-wrap items-end gap-2"><label class="text-sm font-semibold">${esc(labels.role)}<select class="mt-1 block rounded-lg border-zinc-300" data-user-role="${i.id}">${Object.entries(labels.roles).map(([v, name]) => `<option value="${v}" ${i.role === v ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`
        + button(`data-user-save-role="${i.id}"`, labels.save, 'py-2')
        + button(`data-user-toggle-active="${i.id}"`, i.is_active ? labels.deactivate : labels.activate, 'py-2')
        + '</div>');

    const dlItem = (label, value, bold = false) => `<div><dt class="text-zinc-500">${esc(label)}</dt><dd class="${bold ? 'font-semibold' : 'font-medium'}">${value}</dd></div>`;

    const renderOrder = (i) => card(
        head(`<h2 class="text-lg font-bold">${esc(i.order_number)}</h2><p class="mt-1 text-sm text-zinc-600">${esc(i.product || '—')}</p>`, pill(statusText(i.status)))
        + `<dl class="mt-4 grid grid-cols-2 gap-3 text-sm">${dlItem(labels.buyer, esc(i.buyer || '—'))}${dlItem(labels.seller, esc(i.seller || '—'))}${dlItem(labels.total, `${formatMoney(i.total)} JOD`, true)}${dlItem(labels.quantity, i.quantity)}</dl>`);

    const renderSale = (i) => {
        const history = i.adjustments.length
            ? `<div class="mt-4 border-t border-zinc-100 pt-3"><h4 class="text-sm font-bold">${esc(labels.adjustment_history)}</h4><ul class="mt-2 space-y-2 text-xs text-zinc-600">${i.adjustments.map((a) => `<li>${esc(a.reason)} · ${esc(a.created_at ? formatDate(a.created_at) : '—')} · ${esc(labels.sale)} ${formatMoney(a.sale_delta)} / ${esc(labels.commission)} ${formatMoney(a.commission_delta)}</li>`).join('')}</ul></div>`
            : '';
        const original = i.adjustments.length ? `<span class="text-xs text-zinc-500">(${formatMoney(i.sale_amount)} ${esc(labels.original)})</span>` : '';

        return card(
            `<div class="flex flex-wrap items-start justify-between gap-3"><div><h3 class="text-lg font-bold">${esc(i.order_number)}</h3><p class="mt-1 text-sm text-zinc-600">${esc(labels.seller)}: ${esc(i.seller || '—')} · ${esc(formatDate(i.completed_at))}</p></div>`
            + button(`data-sale-adjust="${i.id}"`, labels.record_adjustment, 'py-2') + '</div>'
            + `<dl class="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">${dlItem(labels.sale, `${formatMoney(i.adjusted_sale_amount)} JOD ${original}`, true)}${dlItem(labels.commission, `${formatMoney(i.adjusted_commission_amount)} JOD`, true)}${dlItem(labels.seller_net, `${formatMoney(i.adjusted_seller_net_amount)} JOD`, true)}</dl>`
            + history);
    };

    const renderReport = (i) => card(
        `<div class="flex flex-wrap items-start justify-between gap-3"><div class="min-w-0"><p class="text-sm font-bold">${esc(i.reporter || '—')} · ${esc(i.reportable_type)} #${i.reportable_id}</p><p class="mt-2 break-words text-sm text-zinc-700">${esc(i.reason)}</p><p class="mt-2 text-xs text-zinc-500">${esc(formatDate(i.created_at))}</p></div>${pill(statusText(i.status))}</div>`
        + `<form class="mt-4 flex flex-wrap items-end gap-2" data-report-id="${i.id}"><label class="text-sm font-semibold">${esc(labels.status)}<select name="status" class="mt-1 block rounded-lg border-zinc-300">${options(['open', 'resolved', 'dismissed'], i.status, statusText)}</select></label><button type="submit" class="rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white">${esc(labels.save)}</button></form>`);

    const RENDERERS = {
        categories: renderCategory,
        listings: renderListing,
        hubs: renderHub,
        rewards: renderReward,
        inspections: renderInspection,
        users: renderUser,
        orders: renderOrder,
        reports: renderReport,
    };

    // ───────────── 6) تحميل البيانات ─────────────

    // تحميل قائمة (وحدة عادية)
    async function loadCollection(page = 1, clearMessage = true) {
        const target = $('[data-admin-results]');
        if (!target || !paths[moduleName]?.index) return;
        state.page = page;
        showSkeletons(target);
        if (clearMessage) showMessage(message, '');

        try {
            if (moduleName === 'listings') await loadCategoryOptions();

            const params = new URLSearchParams({ page: String(page), per_page: '12' });
            const term = $('[data-admin-search]')?.value.trim();
            if (term) params.set('q', term);
            root.querySelectorAll('[data-admin-filter]').forEach((filter) => {
                if (filter.value && filter.value !== 'all') params.set(filter.dataset.adminFilter, filter.value);
            });

            const payload = await request(`${paths[moduleName].index}?${params}`);
            state.items = new Map(payload.data.map((item) => [String(item.id), item]));
            target.innerHTML = payload.data.length
                ? payload.data.map(RENDERERS[moduleName] || (() => '')).join('')
                : empty();
            target.setAttribute('aria-busy', 'false');
            setPager('[data-admin-pagination]', payload.meta, 'main');
        } catch (error) {
            showErrorPanel(target, error, 'main');
            setPager('[data-admin-pagination]', null, 'main');
        }
    }

    // تحميل المبيعات (صفحة الطلبات)
    async function loadSales(page = 1, clearMessage = true) {
        const target = $('[data-sales-results]');
        const pager = $('[data-sales-pagination]');
        if (!target) return;
        state.salesPage = page;
        showSkeletons(target);
        if (clearMessage) showMessage($('[data-sales-message]'), '');

        try {
            const params = new URLSearchParams({ page: String(page), per_page: '12' });
            const term = $('[data-sales-search]')?.value.trim();
            if (term) params.set('q', term);

            const payload = await request(`${paths.orders.sales}?${params}`);
            target.innerHTML = payload.data.length ? payload.data.map(renderSale).join('') : empty();
            target.setAttribute('aria-busy', 'false');
            if (pager) pager.innerHTML = pagerMarkup(payload.meta, 'sales');
        } catch (error) {
            showErrorPanel(target, error, 'sales');
            if (pager) pager.innerHTML = '';
        }
    }

    async function loadDashboard() {
        const targets = {
            stats: $('[data-dashboard-stats]'),
            financial: $('[data-dashboard-financial]'),
            inspections: $('[data-dashboard-inspections]'),
            activity: $('[data-dashboard-activity]'),
        };
        showMessage(message, '');

        const fill = (target, html) => {
            target.innerHTML = html;
            target.setAttribute('aria-busy', 'false');
        };
        const emptyText = (text) => `<p class="px-5 py-8 text-center text-sm text-zinc-500">${esc(text)}</p>`;

        try {
            const { data } = await request(paths.dashboard);

            fill(targets.stats, [
                [labels.users, data.stats.users],
                [labels.listings, data.stats.listings],
                [labels.orders, data.stats.orders],
                [labels.inspections, data.stats.inspections],
                [labels.active_rewards_count, `${data.stats.active_rewards} / ${data.stats.rewards}`],
                [labels.verified_hubs_count, `${data.stats.verified_hubs} / ${data.stats.hubs}`],
                [labels.completed_sales, data.stats.completed_sales],
            ].map(([title, value]) => `<article class="admin-stat"><span class="text-sm text-zinc-500">${esc(title)}</span><strong class="mt-1 block text-2xl sm:text-3xl">${esc(value)}</strong></article>`).join(''));

            fill(targets.financial, [
                [labels.completed_sales, data.financial.sales],
                [labels.commission, data.financial.commission],
                [labels.seller_net, data.financial.seller_net],
            ].map(([title, value]) => `<article class="admin-money"><span>${esc(title)}</span><strong>${formatMoney(value)} JOD</strong></article>`).join(''));

            fill(targets.inspections, data.recent_inspections.length
                ? data.recent_inspections.map((i) => `<article class="flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-sm"><div><strong>${esc(i.user || '—')}</strong><span class="mx-2 text-zinc-400">·</span>${esc(i.title)}<p class="mt-1 text-xs text-zinc-500">${esc(i.category || '—')}</p></div><span class="admin-status">${esc(statusText(i.status))}</span></article>`).join('')
                : emptyText(labels.no_inspections));

            fill(targets.activity, data.recent_activity.length
                ? data.recent_activity.map((i) => `<article class="px-5 py-4 text-sm"><strong>${esc(i.action)}</strong><p class="mt-1 text-zinc-600">${esc(i.actor || '—')} · ${esc(i.subject_type)} #${esc(i.subject_id)}</p><p class="mt-1 text-xs text-zinc-500">${esc(formatDate(i.created_at))}</p></article>`).join('')
                : emptyText(labels.no_activity));
        } catch (error) {
            showErrorPanel(message, error, 'main');
            Object.values(targets).forEach((t) => t?.setAttribute('aria-busy', 'false'));
        }
    }

    const loadOrders = async (page = 1) => {
        await loadCollection(page);
        await loadSales(state.salesPage);
    };

    const loadPage = (page = 1) => {
        if (moduleName === 'dashboard') return loadDashboard();
        if (moduleName === 'orders') return loadOrders(page);
        return loadCollection(page);
    };

    // ───────────── 7) إجراءات الحفظ (كلها عبر send) ─────────────

    const changeUserRole = (btn) => {
        const id = btn.dataset.userSaveRole;
        const select = $(`[data-user-role="${CSS.escape(id)}"]`);
        return send({ button: btn, url: idUrl(paths.users.role, id), method: 'PATCH', body: { role: select.value }, onSuccess: reload });
    };

    const toggleUserActive = (btn) => {
        const user = state.items.get(String(btn.dataset.userToggleActive));
        if (!user) return;
        return send({ button: btn, url: idUrl(paths.users.active, user.id), method: 'PATCH', body: { is_active: !user.is_active }, onSuccess: reload });
    };

    const updateReport = (form) => send({
        button: form.querySelector('button[type="submit"]'),
        url: idUrl(paths.reports.update, form.dataset.reportId),
        method: 'PATCH',
        body: { status: form.elements.status.value },
        onSuccess: reload,
    });

    const saveReview = (form) => {
        const f = form.elements;
        return send({
            button: form.querySelector('button[type="submit"]'),
            url: idUrl(paths.inspections.review, form.dataset.reviewId),
            method: 'PATCH',
            body: {
                status: f.status.value,
                condition: f.condition.value,
                brand: f.brand.value || null,
                model: f.model.value || null,
                device_type: f.device_type.value || null,
                estimated_value: f.estimated_value.value === '' ? null : Number(f.estimated_value.value),
                notes: f.notes.value || null,
            },
            onSuccess: reload,
        });
    };

    const saveWalletAdjustment = (form) => send({
        button: form.querySelector('button[type="submit"]'),
        url: paths.orders.walletAdjustment,
        method: 'POST',
        body: { user_id: Number(form.elements.user_id.value), points: Number(form.elements.points.value), reason: form.elements.reason.value },
        errorsBox: form.querySelector('[data-wallet-adjustment-errors]'),
        text: (payload) => `${payload.message} ${labels.balance_after}: ${payload.data.balance_after}`,
        onSuccess: () => {
            $('[data-wallet-adjustment-dialog]').close();
            form.reset();
        },
    });

    const saveSaleAdjustment = (form) => {
        const f = form.elements;
        return send({
            button: form.querySelector('button[type="submit"]'),
            url: idUrl(paths.orders.saleAdjustment, form.dataset.saleId),
            method: 'POST',
            body: {
                sale_delta: Number(f.sale_delta.value),
                commission_delta: Number(f.commission_delta.value),
                seller_net_delta: Number(f.seller_net_delta.value),
                reason: f.reason.value,
            },
            box: $('[data-sales-message]'),
            errorsBox: form.querySelector('[data-sale-adjustment-errors]'),
            onSuccess: async () => {
                $('[data-sale-adjustment-dialog]').close();
                form.reset();
                await loadSales(state.salesPage, false);
            },
        });
    };

    const deleteItem = (btn, item) => {
        if (!window.confirm(labels.confirm_delete)) return;
        return send({ button: btn, url: idUrl(paths[moduleName].delete, item.id), method: 'DELETE', onSuccess: reload });
    };

    // ───────────── 8) الأحداث ─────────────

    const openDialog = (selector) => () => $(selector)?.showModal();
    const closeDialog = (selector) => () => $(selector)?.close();

    // لكل selector دالة تنفذ عند الضغط عليه
    const clickHandlers = [
        ['[data-admin-retry]', (el) => (el.dataset.adminRetry === 'sales' ? loadSales(state.salesPage) : loadPage(state.page))],
        ['[data-admin-page]', (el) => {
            const page = Number(el.dataset.adminPage);
            return el.dataset.adminPager === 'sales' ? loadSales(page) : loadCollection(page);
        }],
        ['[data-admin-create]', () => openEditor()],
        ['[data-admin-cancel]', closeDialog('[data-admin-dialog]')],
        ['[data-wallet-adjustment-open]', openDialog('[data-wallet-adjustment-dialog]')],
        ['[data-wallet-adjustment-cancel]', closeDialog('[data-wallet-adjustment-dialog]')],
        ['[data-sale-adjustment-cancel]', closeDialog('[data-sale-adjustment-dialog]')],
        ['[data-sale-adjust]', (el) => {
            $('[data-sale-adjustment-form]').dataset.saleId = el.dataset.saleAdjust;
            $('[data-sale-adjustment-dialog]')?.showModal();
        }],
        ['[data-user-save-role]', changeUserRole],
        ['[data-user-toggle-active]', toggleUserActive],
        ['[data-admin-action]', (el) => {
            const item = state.items.get(String(el.dataset.id));
            if (!item) return;
            return el.dataset.adminAction === 'edit' ? openEditor(item) : deleteItem(el, item);
        }],
    ];

    root.addEventListener('click', async (event) => {
        for (const [selector, handler] of clickHandlers) {
            const el = event.target.closest(selector);
            if (el) return handler(el);
        }
    });

    const submitHandlers = [
        ['[data-admin-editor]', submitEditor],
        ['[data-review-id]', saveReview],
        ['[data-report-id]', updateReport],
        ['[data-wallet-adjustment-form]', saveWalletAdjustment],
        ['[data-sale-adjustment-form]', saveSaleAdjustment],
    ];

    root.addEventListener('submit', async (event) => {
        const found = submitHandlers.find(([selector]) => event.target.matches(selector));
        if (!found) return;
        event.preventDefault();
        await found[1](event.target);
    });

    // بحث (مع تأخير 300ms) وفلاتر
    const onSearch = (inputSelector, buttonSelector, load) => {
        let timer;
        $(inputSelector)?.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => load(1), 300);
        });
        $(buttonSelector)?.addEventListener('click', () => load(1));
    };

    onSearch('[data-admin-search]', '[data-admin-search-button]', loadPage);
    onSearch('[data-sales-search]', '[data-sales-search-button]', loadSales);
    root.querySelectorAll('[data-admin-filter]').forEach((filter) => {
        filter.addEventListener('change', () => loadPage(1));
    });

    // ───────────── 9) التشغيل ─────────────
    loadPage(1);
}