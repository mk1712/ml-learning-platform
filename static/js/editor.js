document.addEventListener('DOMContentLoaded', () => {
    const editorEl = document.getElementById('code-editor');
    if (!editorEl) return;

    const editor = CodeMirror(editorEl, {
        value: STARTER_CODE || '',
        mode: 'python',
        theme: 'material-darker',
        lineNumbers: true,
        indentUnit: 4,
        tabSize: 4,
        indentWithTabs: false,
        lineWrapping: true,
        extraKeys: {
            'Tab': (cm) => cm.replaceSelection('    '),
            'Ctrl-Enter': () => runCode(),
            'Cmd-Enter': () => runCode()
        }
    });
    editor.setSize(null, 350);

    const output = document.getElementById('code-output');
    const testResults = document.getElementById('test-results');
    const testResultsList = document.getElementById('test-results-list');

    async function runCode() {
        output.innerHTML = '<span class="text-warning">Running...</span>';
        try {
            const resp = await fetch('/api/run', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({code: editor.getValue()})
            });
            const data = await resp.json();
            let html = '';
            if (data.stdout) html += `<pre class="text-success whitespace-pre-wrap">${escapeHtml(data.stdout)}</pre>`;
            if (data.stderr) html += `<pre class="text-danger whitespace-pre-wrap">${escapeHtml(data.stderr)}</pre>`;
            if (!data.stdout && !data.stderr) html = '<span class="text-dim">No output</span>';
            html += `<div class="text-dim mt-3 text-[10px]">Completed in ${data.time}s</div>`;
            output.innerHTML = html;
        } catch (e) {
            output.innerHTML = `<pre class="text-danger">${escapeHtml(e.message)}</pre>`;
        }
    }

    async function submitCode() {
        output.innerHTML = '<span class="text-warning">Submitting...</span>';
        try {
            const resp = await fetch(`/api/submit/${CHAPTER_ID}`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({code: editor.getValue(), section_id: SECTION_ID})
            });
            const data = await resp.json();
            testResults.classList.remove('hidden');
            testResultsList.innerHTML = '';

            data.results.forEach((r, i) => {
                const icon = r.passed
                    ? '<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>'
                    : '<svg class="w-4 h-4 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>';
                const row = document.createElement('div');
                row.className = `flex items-center gap-3 px-3 py-2 rounded-lg ${r.passed ? 'bg-success/5' : 'bg-danger/5'}`;
                row.innerHTML = `${icon}<span class="text-sm">${r.hidden ? 'Hidden test' : escapeHtml(r.label)}</span>
                    <span class="ml-auto text-xs ${r.passed ? 'text-success' : 'text-danger'}">${r.passed ? 'PASS' : 'FAIL'}</span>`;
                if (r.error && !r.hidden) {
                    row.innerHTML += `<span class="text-xs text-danger ml-2">${escapeHtml(r.error)}</span>`;
                }
                testResultsList.appendChild(row);
            });

            if (data.all_passed) {
                output.innerHTML = '<pre class="text-success font-bold">All tests passed! ✓</pre>';
            } else {
                output.innerHTML = '<pre class="text-warning">Some tests failed. Check the results below.</pre>';
            }
        } catch (e) {
            output.innerHTML = `<pre class="text-danger">${escapeHtml(e.message)}</pre>`;
        }
    }

    document.getElementById('btn-run').addEventListener('click', runCode);
    document.getElementById('btn-submit').addEventListener('click', submitCode);
    document.getElementById('btn-clear-output').addEventListener('click', () => {
        output.innerHTML = '<span class="text-dim">Run your code to see output here...</span>';
    });

    const solutionBtn = document.getElementById('btn-solution');
    if (solutionBtn) {
        solutionBtn.addEventListener('click', async () => {
            try {
                const resp = await fetch(`/api/solution/${CHAPTER_ID}`);
                const data = await resp.json();
                if (data.error) {
                    alert(data.error);
                    return;
                }
                editor.setValue(data.solution);
            } catch (e) {
                alert('Submit at least one attempt first.');
            }
        });
    }

    // Mark as Read
    const readBtn = document.getElementById('btn-mark-read');
    if (readBtn) {
        readBtn.addEventListener('click', async () => {
            await fetch(`/api/progress/${CHAPTER_ID}`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({section_id: SECTION_ID, action: 'mark_read'})
            });
            readBtn.outerHTML = `<div class="flex items-center gap-2 text-success">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                <span class="text-[13px] font-medium">Marked as read</span>
            </div>`;
        });
    }
});
