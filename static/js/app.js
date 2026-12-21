document.addEventListener('DOMContentLoaded', () => {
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

    document.querySelectorAll('.sidebar-section').forEach(btn => {
        btn.addEventListener('click', () => {
            const chapters = btn.nextElementSibling;
            if (chapters) {
                chapters.classList.toggle('hidden');
                btn.classList.toggle('expanded');
            }
        });
    });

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
});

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
    // Refresh CodeMirror editors when their tab becomes visible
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

function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}
