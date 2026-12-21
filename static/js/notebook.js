class Cell {
    constructor(notebook, type = 'code', source = '') {
        this.notebook = notebook;
        this.type = type;
        this.source = source;
        this.editor = null;
        this.output = '';
        this.executionTime = null;
        this.rendered = false;
        this.el = this._build();
    }

    _build() {
        const cell = document.createElement('div');
        cell.className = 'nb-cell';
        cell.addEventListener('click', () => this.notebook.focusCell(this));

        const idx = this.notebook.cells.length + 1;

        // Header
        const header = document.createElement('div');
        header.className = 'nb-cell-header';

        const left = document.createElement('div');
        left.className = 'flex items-center gap-2';

        this.cellLabel = document.createElement('span');
        this.cellLabel.className = 'nb-cell-number';
        this.cellLabel.textContent = this.type === 'code' ? `In [${idx}]` : 'Md';
        left.appendChild(this.cellLabel);

        if (this.type === 'code') {
            const runBtn = document.createElement('button');
            runBtn.className = 'nb-run-btn';
            runBtn.innerHTML = '<svg class="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg> Run';
            runBtn.addEventListener('click', (e) => { e.stopPropagation(); this.run(); });
            left.appendChild(runBtn);
        }

        const right = document.createElement('div');
        right.className = 'flex items-center gap-2';

        const typeSelect = document.createElement('select');
        typeSelect.className = 'nb-type-select';
        typeSelect.innerHTML = '<option value="code">Code</option><option value="markdown">Markdown</option>';
        typeSelect.value = this.type;
        typeSelect.addEventListener('change', (e) => {
            e.stopPropagation();
            this.convertType(e.target.value);
        });
        right.appendChild(typeSelect);

        const delBtn = document.createElement('button');
        delBtn.className = 'nb-del-btn';
        delBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>';
        delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.notebook.cells.length > 1) this.notebook.removeCell(this);
        });
        right.appendChild(delBtn);

        header.appendChild(left);
        header.appendChild(right);
        cell.appendChild(header);

        // Editor area
        this.editorWrap = document.createElement('div');
        this.editorWrap.className = 'nb-editor-wrap';
        cell.appendChild(this.editorWrap);

        // Markdown render area
        this.renderArea = document.createElement('div');
        this.renderArea.className = 'nb-markdown-render lesson-body hidden';
        this.renderArea.addEventListener('dblclick', () => this.enterEditMode());
        cell.appendChild(this.renderArea);

        // Output area (code cells only)
        this.outputEl = document.createElement('div');
        this.outputEl.className = 'nb-output hidden';
        cell.appendChild(this.outputEl);

        // Insert button after cell
        const insertBar = document.createElement('div');
        insertBar.className = 'nb-insert-bar';
        const addCode = document.createElement('button');
        addCode.className = 'nb-insert-btn';
        addCode.textContent = '+ Code';
        addCode.addEventListener('click', (e) => {
            e.stopPropagation();
            this.notebook.addCellAfter(this, 'code');
        });
        const addMd = document.createElement('button');
        addMd.className = 'nb-insert-btn';
        addMd.textContent = '+ Markdown';
        addMd.addEventListener('click', (e) => {
            e.stopPropagation();
            this.notebook.addCellAfter(this, 'markdown');
        });
        insertBar.appendChild(addCode);
        insertBar.appendChild(addMd);
        cell.appendChild(insertBar);

        return cell;
    }

    mount() {
        const mode = this.type === 'code' ? 'python' : 'markdown';
        this.editor = CodeMirror(this.editorWrap, {
            value: this.source,
            mode: mode,
            theme: 'material-darker',
            lineNumbers: this.type === 'code',
            indentUnit: 4,
            tabSize: 4,
            indentWithTabs: false,
            lineWrapping: true,
            viewportMargin: Infinity,
            extraKeys: {
                'Tab': (cm) => cm.replaceSelection('    '),
                'Shift-Enter': () => { this.run(); this.notebook.focusNextOrCreate(this); },
                'Ctrl-Enter': () => this.run(),
                'Cmd-Enter': () => this.run()
            }
        });

        if (this.type === 'markdown' && this.source.trim()) {
            this.renderMarkdown();
        }

        // Force refresh after a tick so CodeMirror measures correctly
        setTimeout(() => { if (this.editor) this.editor.refresh(); }, 10);
    }

    focus() {
        this.el.classList.add('nb-cell-focused');
        if (this.type === 'markdown' && this.rendered) return;
        if (this.editor) {
            this.editor.focus();
            this.editor.refresh();
        }
    }

    blur() {
        this.el.classList.remove('nb-cell-focused');
    }

    getSource() {
        if (this.editor) return this.editor.getValue();
        return this.source;
    }

    async run() {
        if (this.type === 'markdown') {
            this.renderMarkdown();
            return;
        }

        this.outputEl.classList.remove('hidden');
        this.outputEl.innerHTML = '<span class="text-warning text-[12px]">Running...</span>';

        try {
            const body = { code: this.getSource() };
            if (this.notebook.kernelId) body.kernel_id = this.notebook.kernelId;

            const resp = await fetch('/api/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await resp.json();
            let html = '';
            const cellNum = this.getCodeIndex() + 1;
            const outLabel = `<span class="nb-cell-number nb-out-label">Out [${cellNum}]</span>`;
            if (data.stdout) html += `<pre class="text-success whitespace-pre-wrap text-[12px]">${escapeHtml(data.stdout)}</pre>`;
            if (data.stderr) html += `<pre class="text-danger whitespace-pre-wrap text-[12px]">${escapeHtml(data.stderr)}</pre>`;
            if (!data.stdout && !data.stderr) html = '<span class="text-dim text-[12px]">No output</span>';
            const timeLabel = `<span class="text-dim text-[10px] ml-auto">${data.time}s</span>`;
            this.outputEl.innerHTML = `<div class="flex items-start gap-3">${outLabel}<div class="flex-1">${html}</div>${timeLabel}</div>`;
            this.executionTime = data.time;
        } catch (e) {
            this.outputEl.innerHTML = `<pre class="text-danger text-[12px]">${escapeHtml(e.message)}</pre>`;
        }

        this.notebook.recordRun();
    }

    renderMarkdown() {
        const src = this.getSource();
        if (!src.trim()) return;
        let html = src
            .replace(/^### (.+)$/gm, '<h3 class="text-base font-semibold mb-2 mt-3">$1</h3>')
            .replace(/^## (.+)$/gm, '<h2 class="text-lg font-bold mb-2 mt-4">$1</h2>')
            .replace(/^# (.+)$/gm, '<h1 class="text-xl font-bold mb-3">$1</h1>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/^(\d+)\. (.+)$/gm, '<div class="ml-4">$1. $2</div>')
            .replace(/^- (.+)$/gm, '<div class="ml-4">&bull; $1</div>')
            .replace(/\n/g, '<br>');
        this.renderArea.innerHTML = html;
        this.renderArea.classList.remove('hidden');
        this.editorWrap.classList.add('hidden');
        this.rendered = true;
    }

    enterEditMode() {
        this.renderArea.classList.add('hidden');
        this.editorWrap.classList.remove('hidden');
        this.rendered = false;
        if (this.editor) {
            this.editor.focus();
            this.editor.refresh();
        }
    }

    convertType(newType) {
        const src = this.getSource();
        this.type = newType;
        this.source = src;
        this.cellLabel.textContent = newType === 'code' ? `In [${this.getCodeIndex() + 1}]` : 'Md';

        this.editorWrap.innerHTML = '';
        this.renderArea.classList.add('hidden');
        this.editorWrap.classList.remove('hidden');
        this.rendered = false;

        if (newType === 'code') {
            this.outputEl.classList.add('hidden');
            this.outputEl.innerHTML = '';
        }

        this.mount();
        this.editor.setValue(src);
    }

    getIndex() {
        return this.notebook.cells.indexOf(this);
    }

    getCodeIndex() {
        let idx = 0;
        for (const c of this.notebook.cells) {
            if (c === this) return idx;
            if (c.type === 'code') idx++;
        }
        return idx;
    }

    clearOutput() {
        this.outputEl.classList.add('hidden');
        this.outputEl.innerHTML = '';
    }
}

class Notebook {
    constructor(container, options = {}) {
        this.container = typeof container === 'string' ? document.getElementById(container) : container;
        this.cells = [];
        this.focusedCell = null;
        this.showSubmit = options.showSubmit || false;
        this.onSubmit = options.onSubmit || null;
        this.onRun = options.onRun || null;
        this.kernelId = null;

        this._buildToolbar();
        this.cellContainer = document.createElement('div');
        this.cellContainer.className = 'nb-cells';
        this.container.appendChild(this.cellContainer);

        this._initKernel();
    }

    async _initKernel() {
        try {
            const resp = await fetch('/api/kernel', { method: 'POST' });
            const data = await resp.json();
            this.kernelId = data.kernel_id;
            if (this._kernelLabel) {
                this._kernelLabel.textContent = 'Kernel: connected';
                this._kernelLabel.classList.remove('text-warning');
                this._kernelLabel.classList.add('text-success');
            }
        } catch (e) {
            console.error('Failed to create kernel:', e);
        }
    }

    _buildToolbar() {
        const toolbar = document.createElement('div');
        toolbar.className = 'nb-toolbar';

        const addCode = this._toolbarBtn('+ Code', () => this.addCell('code'));
        const addMd = this._toolbarBtn('+ Markdown', () => this.addCell('markdown'));
        const runAll = this._toolbarBtn('Run All', () => this.runAll(), 'nb-toolbar-btn-accent');
        const clearAll = this._toolbarBtn('Clear Outputs', () => this.clearAllOutputs());
        const restart = this._toolbarBtn('Restart', () => this.restartKernel(), 'nb-toolbar-btn-restart');

        toolbar.appendChild(addCode);
        toolbar.appendChild(addMd);

        const sep = document.createElement('div');
        sep.className = 'nb-toolbar-sep';
        toolbar.appendChild(sep);

        toolbar.appendChild(runAll);
        toolbar.appendChild(clearAll);
        toolbar.appendChild(restart);

        if (this.showSubmit) {
            const sep2 = document.createElement('div');
            sep2.className = 'nb-toolbar-sep';
            toolbar.appendChild(sep2);
            const submitBtn = this._toolbarBtn('Submit', () => {
                if (this.onSubmit) this.onSubmit(this.getCombinedCode());
            }, 'nb-toolbar-btn-submit');
            toolbar.appendChild(submitBtn);
        }

        const sep3 = document.createElement('div');
        sep3.className = 'nb-toolbar-sep';
        toolbar.appendChild(sep3);

        this._kernelLabel = document.createElement('span');
        this._kernelLabel.className = 'text-[10px] text-warning font-mono';
        this._kernelLabel.textContent = 'Kernel: starting...';
        toolbar.appendChild(this._kernelLabel);

        this.container.appendChild(toolbar);
    }

    _toolbarBtn(label, onclick, cls = '') {
        const btn = document.createElement('button');
        btn.className = 'nb-toolbar-btn ' + cls;
        btn.textContent = label;
        btn.addEventListener('click', onclick);
        return btn;
    }

    loadCells(cells) {
        this.cells = [];
        this.cellContainer.innerHTML = '';
        cells.forEach(c => {
            const cell = new Cell(this, c.type || 'code', c.source || '');
            this.cells.push(cell);
            this.cellContainer.appendChild(cell.el);
            cell.mount();
        });
        if (this.cells.length > 0) this.focusCell(this.cells[0]);
    }

    addCell(type, source = '') {
        const cell = new Cell(this, type, source);
        this.cells.push(cell);
        this.cellContainer.appendChild(cell.el);
        cell.mount();
        this.focusCell(cell);
        this.renumber();
        return cell;
    }

    addCellAfter(afterCell, type, source = '') {
        const idx = this.cells.indexOf(afterCell);
        const cell = new Cell(this, type, source);
        this.cells.splice(idx + 1, 0, cell);
        if (afterCell.el.nextSibling) {
            this.cellContainer.insertBefore(cell.el, afterCell.el.nextSibling);
        } else {
            this.cellContainer.appendChild(cell.el);
        }
        cell.mount();
        this.focusCell(cell);
        this.renumber();
        return cell;
    }

    removeCell(cell) {
        const idx = this.cells.indexOf(cell);
        if (idx === -1) return;
        this.cells.splice(idx, 1);
        cell.el.remove();
        if (this.focusedCell === cell) {
            const next = this.cells[Math.min(idx, this.cells.length - 1)];
            if (next) this.focusCell(next);
        }
        this.renumber();
    }

    focusCell(cell) {
        if (this.focusedCell) this.focusedCell.blur();
        this.focusedCell = cell;
        cell.focus();
    }

    focusNextOrCreate(cell) {
        const idx = this.cells.indexOf(cell);
        if (idx < this.cells.length - 1) {
            this.focusCell(this.cells[idx + 1]);
        } else {
            this.addCell('code');
        }
    }

    async runAll() {
        for (const cell of this.cells) {
            if (cell.type === 'code') await cell.run();
            else cell.renderMarkdown();
        }
    }

    async restartKernel() {
        if (!this.kernelId) return;
        try {
            await fetch(`/api/kernel/${this.kernelId}/restart`, { method: 'POST' });
            this.clearAllOutputs();
            if (this._kernelLabel) {
                this._kernelLabel.textContent = 'Kernel: restarted';
                this._kernelLabel.classList.remove('text-warning');
                this._kernelLabel.classList.add('text-success');
                setTimeout(() => {
                    this._kernelLabel.textContent = 'Kernel: connected';
                }, 1500);
            }
        } catch (e) {
            console.error('Failed to restart kernel:', e);
        }
    }

    clearAllOutputs() {
        this.cells.forEach(c => c.clearOutput());
    }

    getCombinedCode() {
        return this.cells
            .filter(c => c.type === 'code')
            .map(c => c.getSource())
            .join('\n\n');
    }

    renumber() {
        let codeIdx = 1;
        this.cells.forEach(c => {
            if (c.type === 'code') {
                c.cellLabel.textContent = `In [${codeIdx}]`;
                codeIdx++;
            } else {
                c.cellLabel.textContent = 'Md';
            }
        });
    }

    recordRun() {
        if (this.onRun) this.onRun();
    }

    serialize() {
        return this.cells.map(c => ({
            type: c.type,
            source: c.getSource()
        }));
    }
}

function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}
