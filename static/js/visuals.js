const COLORS = {
    accent: '#818cf8', purple: '#c084fc', success: '#34d399',
    danger: '#fb7185', warning: '#fbbf24', teal: '#2dd4bf',
    cream: '#fafafa', muted: '#a1a1aa', dim: '#71717a',
    surface: '#18181b', surface2: '#27272a', border: '#3f3f46',
    blue: '#60a5fa', orange: '#fb923c', rose: '#f43f5e',
    lime: '#a3e635', cyan: '#22d3ee', pink: '#f472b6'
};

const PALETTE = [COLORS.accent, COLORS.success, COLORS.danger, COLORS.warning, COLORS.purple, COLORS.teal, COLORS.blue, COLORS.orange, COLORS.pink, COLORS.lime];

function alpha(hex, a) {
    const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${a})`;
}

const chartDefaults = {
    color: COLORS.muted,
    borderColor: COLORS.border,
    font: { family: 'Inter, system-ui, sans-serif' },
    plugins: {
        legend: { labels: { color: COLORS.muted, font: { size: 11, family: 'Inter' }, padding: 16, usePointStyle: true, pointStyle: 'circle' } },
        tooltip: { backgroundColor: COLORS.surface, titleColor: COLORS.cream, bodyColor: COLORS.muted, borderColor: COLORS.border, borderWidth: 1, padding: 10, cornerRadius: 8, titleFont: { size: 12, weight: 600 }, bodyFont: { size: 11 } }
    },
    scales: {
        x: { ticks: { color: COLORS.dim, font: { size: 10 } }, grid: { color: alpha(COLORS.border, 0.3) }, border: { color: COLORS.border } },
        y: { ticks: { color: COLORS.dim, font: { size: 10 } }, grid: { color: alpha(COLORS.border, 0.3) }, border: { color: COLORS.border } }
    }
};

function renderChart(container, v) {
    const canvas = document.createElement('canvas');
    canvas.style.maxHeight = '320px';
    container.appendChild(canvas);
    const type = v.chart_type || 'bar';
    const datasets = (v.datasets || []).map((ds, i) => {
        const c = ds.color ? (COLORS[ds.color] || ds.color) : PALETTE[i % PALETTE.length];
        const base = { label: ds.label, data: ds.data, borderColor: c, backgroundColor: ['pie','doughnut','polarArea'].includes(type) ? (ds.data||[]).map((_,j)=>alpha(PALETTE[j%PALETTE.length],0.7)) : alpha(c, type==='line'?0.1:0.7) };
        if (type==='line') { base.tension = 0.3; base.pointRadius = 3; base.pointBackgroundColor = c; base.fill = ds.fill !== false; base.borderWidth = 2.5; }
        if (type==='bar') base.borderRadius = 6;
        if (type==='scatter') { base.pointRadius = 5; base.pointBackgroundColor = alpha(c, 0.7); base.showLine = false; }
        return { ...base, ...ds };
    });
    const opts = JSON.parse(JSON.stringify(chartDefaults));
    if (['pie','doughnut','polarArea','radar'].includes(type)) { delete opts.scales; }
    if (v.x_label) opts.scales.x.title = { display: true, text: v.x_label, color: COLORS.muted, font: { size: 11 } };
    if (v.y_label) opts.scales.y.title = { display: true, text: v.y_label, color: COLORS.muted, font: { size: 11 } };
    if (v.stacked) { opts.scales.x.stacked = true; opts.scales.y.stacked = true; }
    if (v.y_percent) opts.scales.y.ticks.callback = val => val + '%';
    if (v.legend === false) opts.plugins.legend = { display: false };
    if (type==='radar') { opts.scales = { r: { ticks: { color: COLORS.dim, backdropColor: 'transparent' }, grid: { color: alpha(COLORS.border, 0.4) }, pointLabels: { color: COLORS.muted, font: { size: 11 } } } }; }
    new Chart(canvas, { type, data: { labels: v.labels, datasets }, options: { responsive: true, maintainAspectRatio: true, animation: { duration: 800, easing: 'easeOutQuart' }, ...opts } });
}

function renderVenn(container, v) {
    const sets = v.sets || [];
    const w = 420, h = 280;
    const colors = sets.map((s,i) => COLORS[s.color] || PALETTE[i]);
    let svg = `<svg viewBox="0 0 ${w} ${h}" class="w-full max-w-md mx-auto" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<defs>`;
    colors.forEach((c,i) => { svg += `<radialGradient id="vg${i}"><stop offset="0%" stop-color="${alpha(c,0.35)}"/><stop offset="100%" stop-color="${alpha(c,0.1)}"/></radialGradient>`; });
    svg += `</defs>`;
    if (sets.length === 2) {
        svg += `<circle cx="160" cy="140" r="100" fill="url(#vg0)" stroke="${colors[0]}" stroke-width="2" opacity="0.85"/>`;
        svg += `<circle cx="260" cy="140" r="100" fill="url(#vg1)" stroke="${colors[1]}" stroke-width="2" opacity="0.85"/>`;
        svg += `<text x="120" y="135" fill="${colors[0]}" font-size="12" font-weight="600" text-anchor="middle" font-family="Inter">${sets[0].label||''}</text>`;
        if (sets[0].items) sets[0].items.forEach((it,j) => { svg += `<text x="120" y="${155+j*16}" fill="${COLORS.muted}" font-size="10" text-anchor="middle" font-family="Inter">${it}</text>`; });
        svg += `<text x="300" y="135" fill="${colors[1]}" font-size="12" font-weight="600" text-anchor="middle" font-family="Inter">${sets[1].label||''}</text>`;
        if (sets[1].items) sets[1].items.forEach((it,j) => { svg += `<text x="300" y="${155+j*16}" fill="${COLORS.muted}" font-size="10" text-anchor="middle" font-family="Inter">${it}</text>`; });
        if (v.intersection) {
            svg += `<text x="210" y="125" fill="${COLORS.cream}" font-size="11" font-weight="600" text-anchor="middle" font-family="Inter">${v.intersection.label||'Both'}</text>`;
            if (v.intersection.items) v.intersection.items.forEach((it,j) => { svg += `<text x="210" y="${143+j*16}" fill="${COLORS.cream}" font-size="10" text-anchor="middle" font-family="Inter">${it}</text>`; });
        }
    } else if (sets.length === 3) {
        svg += `<circle cx="175" cy="120" r="90" fill="url(#vg0)" stroke="${colors[0]}" stroke-width="2" opacity="0.8"/>`;
        svg += `<circle cx="255" cy="120" r="90" fill="url(#vg1)" stroke="${colors[1]}" stroke-width="2" opacity="0.8"/>`;
        svg += `<circle cx="215" cy="190" r="90" fill="url(#vg2)" stroke="${colors[2]}" stroke-width="2" opacity="0.8"/>`;
        svg += `<text x="140" y="100" fill="${colors[0]}" font-size="11" font-weight="600" text-anchor="middle" font-family="Inter">${sets[0].label||''}</text>`;
        svg += `<text x="290" y="100" fill="${colors[1]}" font-size="11" font-weight="600" text-anchor="middle" font-family="Inter">${sets[1].label||''}</text>`;
        svg += `<text x="215" y="240" fill="${colors[2]}" font-size="11" font-weight="600" text-anchor="middle" font-family="Inter">${sets[2].label||''}</text>`;
        if (v.center_label) svg += `<text x="215" y="148" fill="${COLORS.cream}" font-size="11" font-weight="600" text-anchor="middle" font-family="Inter">${v.center_label}</text>`;
    }
    svg += `</svg>`;
    container.innerHTML = svg;
}

function renderFlow(container, v) {
    const steps = v.steps || [];
    const div = document.createElement('div');
    div.className = 'flex flex-col items-center gap-1';
    steps.forEach((step, i) => {
        const c = COLORS[step.color] || PALETTE[i % PALETTE.length];
        const box = document.createElement('div');
        box.className = 'w-full max-w-sm rounded-xl border p-4 text-center transition-all duration-300 hover:scale-[1.02]';
        box.style.cssText = `border-color:${alpha(c,0.3)};background:${alpha(c,0.06)}`;
        box.innerHTML = `<p class="text-[13px] font-semibold" style="color:${c}">${step.label}</p>${step.desc?`<p class="text-[11px] text-muted mt-1">${step.desc}</p>`:''}`;
        div.appendChild(box);
        if (i < steps.length - 1) {
            const arrow = document.createElement('div');
            arrow.innerHTML = `<svg class="w-5 h-5 text-dim mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"/></svg>`;
            if (v.arrow_labels && v.arrow_labels[i]) {
                arrow.innerHTML += `<p class="text-[10px] text-dim text-center">${v.arrow_labels[i]}</p>`;
            }
            div.appendChild(arrow);
        }
    });
    container.appendChild(div);
}

function renderComparison(container, v) {
    const items = v.items || [];
    const cols = v.columns || 2;
    const grid = document.createElement('div');
    grid.className = `grid gap-3`;
    grid.style.gridTemplateColumns = `repeat(${Math.min(cols, 4)}, minmax(0, 1fr))`;
    items.forEach((item, i) => {
        const c = COLORS[item.color] || PALETTE[i % PALETTE.length];
        const card = document.createElement('div');
        card.className = 'rounded-xl border p-4 transition-all duration-300 hover:scale-[1.02]';
        card.style.cssText = `border-color:${alpha(c,0.25)};background:${alpha(c,0.05)}`;
        let html = `<div class="flex items-center gap-2 mb-2"><div class="w-2.5 h-2.5 rounded-full" style="background:${c}"></div><p class="text-[13px] font-semibold" style="color:${c}">${item.label}</p></div>`;
        if (item.items) html += `<ul class="space-y-1">${item.items.map(it=>`<li class="text-[11px] text-cream/70 flex items-start gap-1.5"><span class="text-dim mt-0.5">•</span>${it}</li>`).join('')}</ul>`;
        if (item.value !== undefined) html += `<p class="text-2xl font-bold mt-2" style="color:${c}">${item.value}</p>`;
        if (item.desc) html += `<p class="text-[11px] text-muted mt-1">${item.desc}</p>`;
        card.innerHTML = html;
        grid.appendChild(card);
    });
    container.appendChild(grid);
}

function renderScale(container, v) {
    const points = v.points || [];
    const div = document.createElement('div');
    div.className = 'relative py-6';
    let html = `<div class="relative h-2 rounded-full overflow-hidden" style="background:${COLORS.surface2}">`;
    if (v.gradient) html += `<div class="absolute inset-0 rounded-full" style="background:linear-gradient(to right,${v.gradient.map(g=>COLORS[g]||g).join(',')})"></div>`;
    html += `</div><div class="relative mt-2">`;
    points.forEach(p => {
        const c = COLORS[p.color] || COLORS.accent;
        html += `<div class="absolute transform -translate-x-1/2" style="left:${p.position}%">`;
        html += `<div class="w-3 h-3 rounded-full border-2 -mt-5 mx-auto" style="background:${c};border-color:${COLORS.surface}"></div>`;
        html += `<p class="text-[10px] font-semibold mt-1 whitespace-nowrap text-center" style="color:${c}">${p.label}</p>`;
        if (p.value !== undefined) html += `<p class="text-[9px] text-dim text-center">${p.value}</p>`;
        html += `</div>`;
    });
    html += `</div>`;
    if (v.left_label || v.right_label) {
        html += `<div class="flex justify-between mt-6 text-[10px] text-dim"><span>${v.left_label||''}</span><span>${v.right_label||''}</span></div>`;
    }
    div.innerHTML = html;
    container.appendChild(div);
}

function renderTable(container, v) {
    const tbl = document.createElement('div');
    tbl.className = 'overflow-x-auto rounded-xl border border-border-subtle';
    let html = '<table class="w-full text-[12px]"><thead><tr>';
    (v.headers||[]).forEach((h,i) => { html += `<th class="px-4 py-2.5 text-left font-semibold text-muted bg-surface2/50 border-b border-border-subtle ${i===0?'rounded-tl-xl':''} ${i===v.headers.length-1?'rounded-tr-xl':''}">${h}</th>`; });
    html += '</tr></thead><tbody>';
    (v.rows||[]).forEach((row, ri) => {
        html += `<tr class="${ri%2===0?'bg-transparent':'bg-surface2/20'}">`;
        row.forEach((cell, ci) => {
            const isFirst = ci === 0;
            html += `<td class="px-4 py-2.5 border-b border-border-subtle/50 ${isFirst?'font-medium text-cream':'text-cream/70'}">${cell}</td>`;
        });
        html += '</tr>';
    });
    html += '</tbody></table>';
    tbl.innerHTML = html;
    container.appendChild(tbl);
}

function renderMetrics(container, v) {
    const items = v.items || [];
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-2 md:grid-cols-4 gap-3';
    items.forEach((item, i) => {
        const c = COLORS[item.color] || PALETTE[i % PALETTE.length];
        const card = document.createElement('div');
        card.className = 'rounded-xl border p-4 text-center';
        card.style.cssText = `border-color:${alpha(c,0.2)};background:${alpha(c,0.04)}`;
        card.innerHTML = `<p class="text-2xl font-bold" style="color:${c}">${item.value}</p><p class="text-[11px] text-muted mt-1">${item.label}</p>`;
        grid.appendChild(card);
    });
    container.appendChild(grid);
}

function renderTimeline(container, v) {
    const events = v.events || [];
    const div = document.createElement('div');
    div.className = 'relative pl-6 space-y-4';
    div.innerHTML = `<div class="absolute left-2 top-2 bottom-2 w-0.5 rounded-full" style="background:${alpha(COLORS.border, 0.5)}"></div>`;
    events.forEach((ev, i) => {
        const c = COLORS[ev.color] || PALETTE[i % PALETTE.length];
        const item = document.createElement('div');
        item.className = 'relative';
        item.innerHTML = `<div class="absolute -left-6 top-1 w-3 h-3 rounded-full border-2" style="background:${c};border-color:${COLORS.surface}"></div><p class="text-[12px] font-semibold" style="color:${c}">${ev.label}</p><p class="text-[11px] text-cream/70">${ev.desc||''}</p>`;
        div.appendChild(item);
    });
    container.appendChild(div);
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.visual-container').forEach(el => {
        const v = JSON.parse(el.dataset.visual);
        const render = el.querySelector('.visual-render');
        if (!render) return;
        try {
            switch(v.type) {
                case 'chart': case 'bar': case 'line': case 'pie': case 'doughnut': case 'scatter': case 'radar': case 'polarArea':
                    if (v.type !== 'chart') v.chart_type = v.type;
                    renderChart(render, v); break;
                case 'venn': renderVenn(render, v); break;
                case 'flow': renderFlow(render, v); break;
                case 'comparison': renderComparison(render, v); break;
                case 'scale': renderScale(render, v); break;
                case 'table': renderTable(render, v); break;
                case 'metrics': renderMetrics(render, v); break;
                case 'timeline': renderTimeline(render, v); break;
                default: render.innerHTML = `<p class="text-dim text-xs">Unknown visual type: ${v.type}</p>`;
            }
        } catch(e) { render.innerHTML = `<p class="text-danger text-xs">Visual render error</p>`; console.error('Visual error:', e); }
    });
});
