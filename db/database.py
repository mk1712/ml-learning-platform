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
