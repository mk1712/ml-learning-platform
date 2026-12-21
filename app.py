import os
import sys
import json
from flask import Flask, render_template, request, jsonify

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_DIR, CONTENT_DIR, SECRET_KEY
from db.database import (
    init_db, get_progress, update_progress, mark_read,
    save_quiz_score, save_code_submission, check_chapter_complete,
    record_daily_activity, get_stats, get_activity_data,
    get_recent_submissions, get_section_progress
)
from executor.sandbox import run_code, run_tests
from executor.kernel import kernel_manager

app = Flask(__name__)
app.secret_key = SECRET_KEY

with app.app_context():
    init_db()

def load_curriculum():
    with open(os.path.join(CONTENT_DIR, 'curriculum.json'), encoding='utf-8') as f:
        return json.load(f)

def load_chapter(chapter_id):
    path = os.path.join(CONTENT_DIR, 'topics', f'{chapter_id}.json')
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    return None

def find_chapter_info(curriculum, chapter_id):
    for phase in curriculum['phases']:
        for section in phase['sections']:
            for ch in section.get('chapters', []):
                if ch['id'] == chapter_id:
                    return {
                        'phase': phase['name'],
                        'section': section,
                        'chapter': ch
                    }
    return None

def get_next_chapter(curriculum, chapter_id):
    all_chapters = []
    for phase in curriculum['phases']:
        for section in phase['sections']:
            for ch in section.get('chapters', []):
                all_chapters.append((ch['id'], section['id']))
    for i, (cid, sid) in enumerate(all_chapters):
        if cid == chapter_id and i + 1 < len(all_chapters):
            return all_chapters[i + 1]
    return None

@app.route('/')
def home():
    curriculum = load_curriculum()
    stats = get_stats()
    activity = get_activity_data(90)
    progress_data = get_progress()
    progress_map = {p['chapter_id']: p for p in progress_data}

    current_chapter = None
    all_chapters = []
    for phase in curriculum['phases']:
        for section in phase['sections']:
            for ch in section.get('chapters', []):
                all_chapters.append((ch, section))
                p = progress_map.get(ch['id'])
                if not current_chapter:
                    if not p or p['status'] != 'completed':
                        current_chapter = {'chapter': ch, 'section': section}

    return render_template('home.html',
                           curriculum=curriculum,
                           stats=stats,
                           activity=activity,
                           current_chapter=current_chapter,
                           progress_map=progress_map)

@app.route('/course')
def course():
    curriculum = load_curriculum()
    progress_data = get_progress()
    progress_map = {p['chapter_id']: p for p in progress_data}
    section_prog = {}
    for phase in curriculum['phases']:
        for section in phase['sections']:
            total = len(section.get('chapters', []))
            completed = sum(1 for ch in section.get('chapters', [])
                           if progress_map.get(ch['id'], {}).get('status') == 'completed')
            in_prog = sum(1 for ch in section.get('chapters', [])
                         if progress_map.get(ch['id'], {}).get('status') == 'in_progress')
            section_prog[section['id']] = {
                'total': total, 'completed': completed, 'in_progress': in_prog
            }
    return render_template('course.html',
                           curriculum=curriculum,
                           progress_map=progress_map,
                           section_prog=section_prog)

@app.route('/chapter/<chapter_id>')
def chapter(chapter_id):
    curriculum = load_curriculum()
    info = find_chapter_info(curriculum, chapter_id)
    if not info:
        return "Chapter not found", 404
    content = load_chapter(chapter_id)
    progress = get_progress(chapter_id)
    submissions = get_recent_submissions(chapter_id)
    next_ch = get_next_chapter(curriculum, chapter_id)
    return render_template('chapter.html',
                           info=info,
                           content=content,
                           progress=progress,
                           submissions=submissions,
                           next_chapter=next_ch,
                           curriculum=curriculum)

@app.route('/sandbox')
def sandbox():
    curriculum = load_curriculum()
    return render_template('sandbox.html', curriculum=curriculum)

@app.route('/api/progress', methods=['GET'])
def api_progress():
    return jsonify(get_progress())

@app.route('/api/progress/<chapter_id>', methods=['POST'])
def api_update_progress(chapter_id):
    data = request.json
    section_id = data.get('section_id', '')
    action = data.get('action', '')
    if action == 'mark_read':
        mark_read(chapter_id, section_id)
        record_daily_activity(chapters_completed=0)
    elif action == 'start':
        update_progress(chapter_id, section_id, status='in_progress')
    completed = check_chapter_complete(chapter_id)
    return jsonify({'ok': True, 'completed': completed, 'progress': get_progress(chapter_id)})

@app.route('/api/run', methods=['POST'])
def api_run():
    data = request.json
    code = data.get('code', '')
    kernel_id = data.get('kernel_id')
    if kernel_id:
        kernel = kernel_manager.get_or_create(kernel_id)
        result = kernel.execute(code)
    else:
        result = run_code(code)
    record_daily_activity(code_runs=1)
    return jsonify(result)

@app.route('/api/kernel', methods=['POST'])
def api_kernel_create():
    kernel = kernel_manager.get_or_create()
    return jsonify({'kernel_id': kernel.kernel_id})

@app.route('/api/kernel/<kernel_id>/restart', methods=['POST'])
def api_kernel_restart(kernel_id):
    kernel_manager.restart(kernel_id)
    return jsonify({'ok': True})

@app.route('/api/submit/<chapter_id>', methods=['POST'])
def api_submit(chapter_id):
    data = request.json
    code = data.get('code', '')
    content = load_chapter(chapter_id)
    if not content or 'exercise' not in content:
        return jsonify({'error': 'No exercise found'}), 404
    test_cases = content['exercise']['test_cases']
    result = run_tests(code, test_cases)
    section_id = data.get('section_id', '')
    output = json.dumps(result['results'], indent=2)
    save_code_submission(chapter_id, section_id, code, output, result['all_passed'])
    check_chapter_complete(chapter_id)
    return jsonify(result)

@app.route('/api/quiz/<chapter_id>', methods=['POST'])
def api_quiz(chapter_id):
    data = request.json
    answers = data.get('answers', [])
    section_id = data.get('section_id', '')
    content = load_chapter(chapter_id)
    if not content:
        return jsonify({'error': 'Chapter not found'}), 404
    quiz = content.get('quiz', [])
    correct = 0
    results = []
    for i, q in enumerate(quiz):
        is_correct = i < len(answers) and answers[i] == q['correct']
        if is_correct:
            correct += 1
        results.append({
            'correct': is_correct,
            'correct_answer': q['correct'],
            'explanation': q['explanation']
        })
    score = round(correct / len(quiz) * 100) if quiz else 0
    save_quiz_score(chapter_id, section_id, score)
    record_daily_activity(quizzes_taken=1)
    check_chapter_complete(chapter_id)
    return jsonify({'score': score, 'results': results})

@app.route('/api/stats')
def api_stats():
    return jsonify(get_stats())

@app.route('/api/streak')
def api_streak():
    return jsonify(get_activity_data(90))

@app.route('/api/solution/<chapter_id>')
def api_solution(chapter_id):
    content = load_chapter(chapter_id)
    if not content or 'exercise' not in content:
        return jsonify({'error': 'Not found'}), 404
    progress = get_progress(chapter_id)
    if not progress or progress['code_submissions'] < 1:
        return jsonify({'error': 'Submit at least one attempt first'}), 403
    return jsonify({'solution': content['exercise']['solution']})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(debug=True, host='0.0.0.0', port=port)
