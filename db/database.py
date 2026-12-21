import sqlite3
import os
from datetime import date, datetime

from config import DB_PATH

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = get_db()
    schema_path = os.path.join(os.path.dirname(__file__), 'schema.sql')
    with open(schema_path) as f:
        conn.executescript(f.read())
    conn.close()

def get_progress(chapter_id=None):
    conn = get_db()
    if chapter_id:
        row = conn.execute('SELECT * FROM progress WHERE chapter_id = ?', (chapter_id,)).fetchone()
        conn.close()
        return dict(row) if row else None
    rows = conn.execute('SELECT * FROM progress').fetchall()
    conn.close()
    return [dict(r) for r in rows]

def update_progress(chapter_id, section_id, **fields):
    conn = get_db()
    existing = conn.execute('SELECT * FROM progress WHERE chapter_id = ?', (chapter_id,)).fetchone()
    now = datetime.now().isoformat()
    if existing:
        sets = ', '.join(f'{k} = ?' for k in fields)
        vals = list(fields.values()) + [chapter_id]
        conn.execute(f'UPDATE progress SET {sets} WHERE chapter_id = ?', vals)
    else:
        fields['chapter_id'] = chapter_id
        fields['section_id'] = section_id
        fields['started_at'] = now
        fields['status'] = fields.get('status', 'in_progress')
        cols = ', '.join(fields.keys())
        placeholders = ', '.join('?' for _ in fields)
        conn.execute(f'INSERT INTO progress ({cols}) VALUES ({placeholders})', list(fields.values()))
    conn.commit()
    conn.close()

def mark_read(chapter_id, section_id):
    update_progress(chapter_id, section_id, read_complete=1, status='in_progress')

def save_quiz_score(chapter_id, section_id, score):
    conn = get_db()
    existing = conn.execute('SELECT * FROM progress WHERE chapter_id = ?', (chapter_id,)).fetchone()
    conn.close()
    attempts = (existing['quiz_attempts'] + 1) if existing else 1
    best = max(score, existing['quiz_score'] or 0) if existing and existing['quiz_score'] else score
    update_progress(chapter_id, section_id, quiz_score=best, quiz_attempts=attempts)

def save_code_submission(chapter_id, section_id, code, output, passed):
    conn = get_db()
    conn.execute(
        'INSERT INTO code_submissions (chapter_id, code, output, passed) VALUES (?, ?, ?, ?)',
        (chapter_id, code, output, passed)
    )
    conn.commit()
    existing = conn.execute('SELECT * FROM progress WHERE chapter_id = ?', (chapter_id,)).fetchone()
    conn.close()
    subs = (existing['code_submissions'] + 1) if existing else 1
    fields = {'code_submissions': subs}
    if passed:
        fields['code_passed'] = 1
    update_progress(chapter_id, section_id, **fields)

def check_chapter_complete(chapter_id):
    p = get_progress(chapter_id)
    if p and p['read_complete'] and p['quiz_score'] is not None and p['code_passed']:
        conn = get_db()
        conn.execute(
            "UPDATE progress SET status = 'completed', completed_at = ? WHERE chapter_id = ?",
            (datetime.now().isoformat(), chapter_id)
        )
        conn.commit()
        conn.close()
        record_daily_activity(chapters_completed=1)
        return True
    return False

def record_daily_activity(**fields):
    today = date.today().isoformat()
    conn = get_db()
    existing = conn.execute('SELECT * FROM daily_activity WHERE date = ?', (today,)).fetchone()
    if existing:
        sets = ', '.join(f'{k} = {k} + ?' for k in fields)
        conn.execute(f'UPDATE daily_activity SET {sets} WHERE date = ?', list(fields.values()) + [today])
    else:
        fields['date'] = today
        cols = ', '.join(fields.keys())
        placeholders = ', '.join('?' for _ in fields)
        conn.execute(f'INSERT INTO daily_activity ({cols}) VALUES ({placeholders})', list(fields.values()))
    conn.commit()
    conn.close()

def get_stats():
    conn = get_db()
    total_completed = conn.execute("SELECT COUNT(*) as c FROM progress WHERE status = 'completed'").fetchone()['c']
    total_in_progress = conn.execute("SELECT COUNT(*) as c FROM progress WHERE status = 'in_progress'").fetchone()['c']
    avg_quiz = conn.execute("SELECT AVG(quiz_score) as a FROM progress WHERE quiz_score IS NOT NULL").fetchone()['a']
    total_time = conn.execute("SELECT COALESCE(SUM(time_spent_seconds), 0) as t FROM progress").fetchone()['t']
    streak = calculate_streak(conn)
    conn.close()
    return {
        'completed': total_completed,
        'in_progress': total_in_progress,
        'avg_quiz': round(avg_quiz, 1) if avg_quiz else 0,
        'total_time_hours': round(total_time / 3600, 1),
        'streak': streak
    }

def calculate_streak(conn):
    rows = conn.execute('SELECT date FROM daily_activity ORDER BY date DESC').fetchall()
    if not rows:
        return 0
    today = date.today()
    streak = 0
    for row in rows:
        d = date.fromisoformat(row['date'])
        expected = today if streak == 0 else date.fromordinal(today.toordinal() - streak)
        if d == expected:
            streak += 1
        elif streak == 0 and d == date.fromordinal(today.toordinal() - 1):
            streak = 1
        else:
            break
    return streak

def get_activity_data(days=90):
    conn = get_db()
    rows = conn.execute(
        'SELECT * FROM daily_activity ORDER BY date DESC LIMIT ?', (days,)
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_recent_submissions(chapter_id, limit=5):
    conn = get_db()
    rows = conn.execute(
        'SELECT * FROM code_submissions WHERE chapter_id = ? ORDER BY submitted_at DESC LIMIT ?',
        (chapter_id, limit)
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_section_progress():
    conn = get_db()
    rows = conn.execute('''
        SELECT section_id,
               COUNT(*) as total,
               SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
        FROM progress
        GROUP BY section_id
    ''').fetchall()
    conn.close()
    return {r['section_id']: {'total': r['total'], 'completed': r['completed']} for r in rows}

def increment_time(chapter_id, seconds):
    conn = get_db()
    existing = conn.execute('SELECT * FROM progress WHERE chapter_id = ?', (chapter_id,)).fetchone()
    if existing:
        conn.execute('UPDATE progress SET time_spent_seconds = time_spent_seconds + ? WHERE chapter_id = ?', (seconds, chapter_id))
    conn.commit()
    conn.close()

ACHIEVEMENT_DEFS = [
    {'id': 'first_steps', 'name': 'First Steps', 'description': 'Complete your first chapter', 'icon': 'rocket'},
    {'id': 'bookworm', 'name': 'Bookworm', 'description': 'Read 10 chapters', 'icon': 'book'},
    {'id': 'quiz_master', 'name': 'Quiz Master', 'description': 'Score 100% on 5 quizzes', 'icon': 'star'},
    {'id': 'code_warrior', 'name': 'Code Warrior', 'description': 'Pass 10 code exercises', 'icon': 'code'},
    {'id': 'streak_3', 'name': 'Streak Builder', 'description': '3-day learning streak', 'icon': 'fire'},
    {'id': 'streak_7', 'name': 'Week Warrior', 'description': '7-day learning streak', 'icon': 'trophy'},
    {'id': 'deep_diver', 'name': 'Deep Diver', 'description': 'Complete an entire section', 'icon': 'anchor'},
    {'id': 'speed_demon', 'name': 'Speed Demon', 'description': 'Complete a chapter in under 10 minutes', 'icon': 'bolt'},
    {'id': 'half_way', 'name': 'Halfway There', 'description': 'Complete 50 chapters', 'icon': 'flag'},
    {'id': 'centurion', 'name': 'Centurion', 'description': 'Run 100 code cells', 'icon': 'terminal'},
]

def get_achievements():
    conn = get_db()
    rows = conn.execute('SELECT * FROM achievements ORDER BY earned_at DESC').fetchall()
    conn.close()
    earned = {r['id']: dict(r) for r in rows}
    result = []
    for a in ACHIEVEMENT_DEFS:
        entry = dict(a)
        if a['id'] in earned:
            entry['earned'] = True
            entry['earned_at'] = earned[a['id']]['earned_at']
        else:
            entry['earned'] = False
        result.append(entry)
    return result

def check_and_award_achievements():
    conn = get_db()
    earned = set(r['id'] for r in conn.execute('SELECT id FROM achievements').fetchall())
    new = []

    completed = conn.execute("SELECT COUNT(*) as c FROM progress WHERE status = 'completed'").fetchone()['c']
    reads = conn.execute("SELECT COUNT(*) as c FROM progress WHERE read_complete = 1").fetchone()['c']
    perfect_quizzes = conn.execute("SELECT COUNT(*) as c FROM progress WHERE quiz_score = 100").fetchone()['c']
    code_passed = conn.execute("SELECT COUNT(*) as c FROM progress WHERE code_passed = 1").fetchone()['c']
    streak = calculate_streak(conn)
    code_runs_total = conn.execute("SELECT COALESCE(SUM(code_runs), 0) as c FROM daily_activity").fetchone()['c']
    fast_chapters = conn.execute("SELECT COUNT(*) as c FROM progress WHERE status = 'completed' AND time_spent_seconds > 0 AND time_spent_seconds < 600").fetchone()['c']

    checks = [
        ('first_steps', completed >= 1),
        ('bookworm', reads >= 10),
        ('quiz_master', perfect_quizzes >= 5),
        ('code_warrior', code_passed >= 10),
        ('streak_3', streak >= 3),
        ('streak_7', streak >= 7),
        ('speed_demon', fast_chapters >= 1),
        ('half_way', completed >= 50),
        ('centurion', code_runs_total >= 100),
    ]

    section_ids = set(r['section_id'] for r in conn.execute("SELECT DISTINCT section_id FROM progress WHERE status = 'completed'").fetchall())
    if section_ids:
        checks.append(('deep_diver', True))

    for aid, condition in checks:
        if aid not in earned and condition:
            a_def = next((a for a in ACHIEVEMENT_DEFS if a['id'] == aid), None)
            if a_def:
                conn.execute('INSERT OR IGNORE INTO achievements (id, name, description, icon) VALUES (?, ?, ?, ?)',
                             (aid, a_def['name'], a_def['description'], a_def['icon']))
                new.append(a_def)

    conn.commit()
    conn.close()
    return new

def get_notes(chapter_id):
    conn = get_db()
    rows = conn.execute('SELECT * FROM notes WHERE chapter_id = ? ORDER BY created_at DESC', (chapter_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def save_note(chapter_id, content):
    conn = get_db()
    cur = conn.execute('INSERT INTO notes (chapter_id, content) VALUES (?, ?)', (chapter_id, content))
    conn.commit()
    note_id = cur.lastrowid
    conn.close()
    return note_id

def delete_note(note_id):
    conn = get_db()
    conn.execute('DELETE FROM notes WHERE id = ?', (note_id,))
    conn.commit()
    conn.close()

def get_goal():
    conn = get_db()
    row = conn.execute("SELECT value FROM settings WHERE key = 'weekly_goal'").fetchone()
    conn.close()
    if row:
        return {'chapters_per_week': int(row['value'])}
    return {'chapters_per_week': 3}

def set_goal(chapters_per_week):
    conn = get_db()
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('weekly_goal', ?)", (str(chapters_per_week),))
    conn.commit()
    conn.close()
