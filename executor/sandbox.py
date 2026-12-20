import subprocess
import sys
import time
import tempfile
import os
import json

from config import EXECUTOR_TIMEOUT

def run_code(code, timeout=None):
    timeout = timeout or EXECUTOR_TIMEOUT
    with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False, encoding='utf-8') as f:
        f.write(code)
        tmp_path = f.name
    try:
        start = time.time()
        result = subprocess.run(
            [sys.executable, '-I', tmp_path],
            capture_output=True,
            text=True,
            timeout=timeout,
            cwd=tempfile.gettempdir()
        )
        elapsed = round(time.time() - start, 3)
        return {
            'stdout': result.stdout,
            'stderr': result.stderr,
            'returncode': result.returncode,
            'time': elapsed,
            'error': None
        }
    except subprocess.TimeoutExpired:
        return {
            'stdout': '',
            'stderr': f'Execution timed out after {timeout} seconds',
            'returncode': -1,
            'time': timeout,
            'error': 'timeout'
        }
    except Exception as e:
        return {
            'stdout': '',
            'stderr': str(e),
            'returncode': -1,
            'time': 0,
            'error': 'execution_error'
        }
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass

def run_tests(code, test_cases):
    results = []
    all_passed = True
    for i, tc in enumerate(test_cases):
        test_code = code + '\n\n'
        test_code += f'# --- Test case {i+1} ---\n'
        test_code += f'import json as _json\n'
        test_code += f'try:\n'
        test_code += f'    _result = {tc["call"]}\n'
        if 'expected' in tc:
            test_code += f'    _expected = {tc["expected"]}\n'
            test_code += f'    _pass = (_result == _expected)\n'
        elif 'check' in tc:
            test_code += f'    result = _result\n'
            test_code += f'    _pass = bool({tc["check"]})\n'
        else:
            test_code += f'    _pass = True\n'
        test_code += f'    print(_json.dumps({{"pass": _pass, "result": repr(_result)}}))\n'
        test_code += f'except Exception as _e:\n'
        test_code += f'    print(_json.dumps({{"pass": False, "error": str(_e)}}))\n'

        output = run_code(test_code)
        stdout = output['stdout'].strip()
        try:
            parsed = json.loads(stdout.split('\n')[-1]) if stdout else {'pass': False, 'error': 'No output'}
        except (json.JSONDecodeError, IndexError):
            parsed = {'pass': False, 'error': output['stderr'] or 'Invalid output'}

        passed = parsed.get('pass', False)
        if not passed:
            all_passed = False

        results.append({
            'label': tc.get('label', f'Test {i+1}'),
            'passed': passed,
            'result': parsed.get('result', ''),
            'error': parsed.get('error', ''),
            'hidden': tc.get('hidden', False)
        })

    return {'results': results, 'all_passed': all_passed}
