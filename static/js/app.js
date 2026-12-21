document.addEventListener('DOMContentLoaded', () => {
    // --- Sidebar Toggle ---
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('menu-toggle');
    const overlay = document.getElementById('sidebar-overlay');

    if (toggle) {
        toggle.addEventListener('click', () => {
            sidebar.classList.toggle('-translate-x-full');
            overlay.classList.toggle('hidden');
        });
    }
    if (overlay) {
        overlay.addEventListener('click', () => {
            sidebar.classList.add('-translate-x-full');
            overlay.classList.add('hidden');
        });
    }

    // --- Sidebar Section Expand ---
    document.querySelectorAll('.sidebar-section').forEach(btn => {
        btn.addEventListener('click', () => {
            const chapters = btn.nextElementSibling;
            if (chapters) {
                chapters.classList.toggle('hidden');
                btn.classList.toggle('expanded');
            }
        });
    });

    // --- Sidebar Auto-Expand Current Chapter ---
    const currentChapterLink = sidebar ? sidebar.querySelector('a.text-accent.font-medium') : null;
    if (currentChapterLink) {
        const chaptersDiv = currentChapterLink.closest('.sidebar-chapters');
        if (chaptersDiv) {
            chaptersDiv.classList.remove('hidden');
            const sectionBtn = chaptersDiv.previousElementSibling;
            if (sectionBtn) sectionBtn.classList.add('expanded');
        }
        currentChapterLink.classList.add('bg-accent/10', 'rounded-md');
        setTimeout(() => {
            currentChapterLink.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 100);
    }

    // --- Course Page Section Expand ---
    document.querySelectorAll('.course-section').forEach(btn => {
        btn.addEventListener('click', () => {
            const chapters = btn.nextElementSibling;
            const arrow = btn.querySelector('.course-arrow');
            if (chapters) {
                chapters.classList.toggle('hidden');
                if (arrow) arrow.classList.toggle('rotate-180');
            }
        });
    });

    // --- Search ---
    const searchTrigger = document.getElementById('search-trigger');
    const searchModal = document.getElementById('search-modal');
    const searchBackdrop = document.getElementById('search-backdrop');
    const searchInput = document.getElementById('search-input');
    const searchResults = document.getElementById('search-results');

    function openSearch() {
        if (!searchModal) return;
        searchModal.classList.remove('hidden');
        setTimeout(() => searchInput.focus(), 50);
    }
    function closeSearch() {
        if (!searchModal) return;
        searchModal.classList.add('hidden');
        searchInput.value = '';
        searchResults.innerHTML = '';
    }

    if (searchTrigger) searchTrigger.addEventListener('click', openSearch);
    if (searchBackdrop) searchBackdrop.addEventListener('click', closeSearch);

    document.addEventListener('keydown', (e) => {
        if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && !document.activeElement.classList.contains('CodeMirror')) {
            e.preventDefault();
            openSearch();
        }
        if (e.key === 'Escape' && searchModal && !searchModal.classList.contains('hidden')) {
            closeSearch();
        }
    });

    let searchTimeout;
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            const q = searchInput.value.trim();
            if (q.length < 2) { searchResults.innerHTML = '<p class="text-dim text-[12px] px-3 py-4 text-center">Type at least 2 characters...</p>'; return; }
            searchTimeout = setTimeout(async () => {
                try {
                    const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
                    const data = await resp.json();
                    if (data.length === 0) {
                        searchResults.innerHTML = '<p class="text-dim text-[12px] px-3 py-4 text-center">No results found</p>';
                        return;
                    }
                    searchResults.innerHTML = data.map(r => {
                        if (r.type === 'chapter') {
                            return `<a href="/chapter/${r.id}" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface2/50 transition-colors">
                                <div class="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                                    <svg class="w-3.5 h-3.5 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
                                </div>
                                <div>
                                    <p class="text-[13px] text-cream">${escapeHtml(r.title)}</p>
                                    <p class="text-[11px] text-dim">${escapeHtml(r.section)}</p>
                                </div>
                            </a>`;
                        }
                        return `<a href="/course" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface2/50 transition-colors">
                            <div class="w-7 h-7 rounded-lg bg-purple/10 flex items-center justify-center flex-shrink-0">
                                <svg class="w-3.5 h-3.5 text-purple" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z"/></svg>
                            </div>
                            <div>
                                <p class="text-[13px] text-cream">${escapeHtml(r.title)}</p>
                                <p class="text-[11px] text-dim">${escapeHtml(r.phase)}</p>
                            </div>
                        </a>`;
                    }).join('');
                } catch (e) {
                    searchResults.innerHTML = '<p class="text-danger text-[12px] px-3 py-4 text-center">Search failed</p>';
                }
            }, 200);
        });
    }
});

// --- Tab Switching ---
function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.chapter-tab').forEach(el => {
        el.classList.remove('bg-surface2', 'text-cream', 'shadow-sm');
        el.classList.add('text-dim');
    });
    const target = document.getElementById('tab-' + tabName);
    if (target) target.classList.remove('hidden');
    const btn = document.querySelector(`.chapter-tab[data-tab="${tabName}"]`);
    if (btn) {
        btn.classList.add('bg-surface2', 'text-cream', 'shadow-sm');
        btn.classList.remove('text-dim');
    }
    if (target) {
        setTimeout(() => {
            target.querySelectorAll('.CodeMirror').forEach(el => {
                if (el.CodeMirror) el.CodeMirror.refresh();
            });
        }, 50);
    }
}

document.querySelectorAll('.chapter-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// --- Achievement Toasts ---
function showAchievementToasts(achievements) {
    if (!achievements || !achievements.length) return;
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
        rocket: '&#128640;', book: '&#128214;', star: '&#11088;', code: '&#128187;',
        fire: '&#128293;', trophy: '&#127942;', anchor: '&#9875;', bolt: '&#9889;',
        flag: '&#127937;', terminal: '&#128433;'
    };

    achievements.forEach((a, i) => {
        setTimeout(() => {
            const toast = document.createElement('div');
            toast.className = 'pointer-events-auto bg-surface border border-accent/30 rounded-xl px-5 py-4 shadow-2xl flex items-center gap-3 animate-toast-in';
            toast.innerHTML = `
                <span class="text-2xl">${icons[a.icon] || '&#127881;'}</span>
                <div>
                    <p class="text-[11px] font-semibold text-accent uppercase tracking-wider">Achievement Unlocked!</p>
                    <p class="text-[14px] font-bold text-cream">${escapeHtml(a.name)}</p>
                    <p class="text-[11px] text-dim">${escapeHtml(a.description)}</p>
                </div>
            `;
            container.appendChild(toast);
            setTimeout(() => {
                toast.classList.add('animate-toast-out');
                setTimeout(() => toast.remove(), 400);
            }, 4000);
        }, i * 500);
    });
}

function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}
