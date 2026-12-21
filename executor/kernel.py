import subprocess
import sys
import os
import time
import json
import threading
import uuid
import tempfile

from config import EXECUTOR_TIMEOUT

SENTINEL = '__KERNEL_EXEC_DONE__'

KERNEL_SCRIPT = r'''
import sys, io, traceback, time, json

SENTINEL = '__KERNEL_EXEC_DONE__'
_ns = {"__builtins__": __builtins__}

while True:
    try:
        header = sys.stdin.readline()
        if not header:
            break
        header = header.strip()
        if not header.startswith('EXEC:'):
            continue
        n_lines = int(header.split(':')[1])
        code_lines = []
        for _ in range(n_lines):
            code_lines.append(sys.stdin.readline().rstrip('\n'))
        code = '\n'.join(code_lines)
    except Exception:
        break

    _old_stdout = sys.stdout
    _old_stderr = sys.stderr
    sys.stdout = _out = io.StringIO()
    sys.stderr = _err = io.StringIO()

    _start = time.time()
    _error = None
    try:
        exec(code, _ns)
    except Exception:
        _error = traceback.format_exc()
    _elapsed = round(time.time() - _start, 3)

    sys.stdout = _old_stdout
    sys.stderr = _old_stderr

    _stdout_text = _out.getvalue()
    _stderr_text = _err.getvalue()
    if _error:
        _stderr_text = (_stderr_text + '\n' + _error).strip()

    result = json.dumps({
        'stdout': _stdout_text,
        'stderr': _stderr_text,
        'time': _elapsed
    })
    _old_stdout.write(result + '\n')
    _old_stdout.write(SENTINEL + '\n')
    _old_stdout.flush()
'''


class Kernel:
    def __init__(self, kernel_id=None):
        self.kernel_id = kernel_id or str(uuid.uuid4())
        self.execution_count = 0
        self.created_at = time.time()
        self.last_used = time.time()
        self._proc = None
        self._lock = threading.Lock()
        self._start_process()

    def _start_process(self):
        script_path = os.path.join(tempfile.gettempdir(), f'kernel_{self.kernel_id}.py')
        with open(script_path, 'w', encoding='utf-8') as f:
            f.write(KERNEL_SCRIPT)
        self._proc = subprocess.Popen(
            [sys.executable, '-u', script_path],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            cwd=tempfile.gettempdir()
        )

    def _is_alive(self):
        return self._proc is not None and self._proc.poll() is None

    def execute(self, code, timeout=None):
        timeout = timeout or EXECUTOR_TIMEOUT
        self.last_used = time.time()
        self.execution_count += 1

        with self._lock:
            if not self._is_alive():
                self._start_process()

            lines = code.split('\n')
            header = f'EXEC:{len(lines)}\n'
            payload = header + '\n'.join(lines) + '\n'

            try:
                self._proc.stdin.write(payload)
                self._proc.stdin.flush()
            except (BrokenPipeError, OSError):
                self._start_process()
                self._proc.stdin.write(payload)
                self._proc.stdin.flush()

            output_lines = []
            start = time.time()
            while True:
                if time.time() - start > timeout:
                    self._proc.kill()
                    self._proc = None
                    return {
                        'stdout': '',
                        'stderr': f'Execution timed out after {timeout} seconds',
                        'returncode': -1,
                        'time': timeout,
                        'error': 'timeout'
                    }
                line = self._proc.stdout.readline()
                if not line:
                    break
                line = line.rstrip('\n')
                if line == SENTINEL:
                    break
                output_lines.append(line)

            raw = '\n'.join(output_lines)
            try:
                result = json.loads(raw)
            except (json.JSONDecodeError, ValueError):
                result = {'stdout': raw, 'stderr': '', 'time': 0}

            return {
                'stdout': result.get('stdout', ''),
                'stderr': result.get('stderr', ''),
                'returncode': 0 if not result.get('stderr') else 1,
                'time': result.get('time', 0),
                'error': None
            }

    def restart(self):
        with self._lock:
            if self._is_alive():
                self._proc.kill()
            self._proc = None
            self.execution_count = 0
            self._start_process()

    def destroy(self):
        with self._lock:
            if self._is_alive():
                self._proc.kill()
            self._proc = None
            script_path = os.path.join(tempfile.gettempdir(), f'kernel_{self.kernel_id}.py')
            try:
                os.unlink(script_path)
            except OSError:
                pass


class KernelManager:
    def __init__(self, max_idle_seconds=3600):
        self.kernels = {}
        self.max_idle = max_idle_seconds
        self._lock = threading.Lock()

    def get_or_create(self, kernel_id=None):
        with self._lock:
            if kernel_id and kernel_id in self.kernels:
                return self.kernels[kernel_id]
            k = Kernel(kernel_id)
            self.kernels[k.kernel_id] = k
            return k

    def get(self, kernel_id):
        with self._lock:
            return self.kernels.get(kernel_id)

    def restart(self, kernel_id):
        with self._lock:
            k = self.kernels.get(kernel_id)
            if k:
                k.restart()
                return True
            return False

    def destroy(self, kernel_id):
        with self._lock:
            k = self.kernels.pop(kernel_id, None)
            if k:
                k.destroy()
                return True
            return False

    def cleanup_idle(self):
        now = time.time()
        with self._lock:
            to_remove = [kid for kid, k in self.kernels.items()
                         if now - k.last_used > self.max_idle]
            for kid in to_remove:
                self.kernels[kid].destroy()
                del self.kernels[kid]


kernel_manager = KernelManager()
