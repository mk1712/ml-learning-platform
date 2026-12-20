document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('quiz-container');
    if (!container) return;

    const answers = {};
    let submitted = false;

    document.querySelectorAll('.quiz-option').forEach(btn => {
        btn.addEventListener('click', () => {
            if (submitted) return;
            const q = parseInt(btn.dataset.question);
            const o = parseInt(btn.dataset.option);
            answers[q] = o;

            btn.parentElement.querySelectorAll('.quiz-option').forEach(b => {
                b.classList.remove('border-accent', 'bg-accent-glow');
                b.classList.add('border-border-subtle');
            });
            btn.classList.remove('border-border-subtle');
            btn.classList.add('border-accent', 'bg-accent-glow');

            if (Object.keys(answers).length === QUIZ_DATA.length) {
                submitQuiz();
            }
        });
    });

    async function submitQuiz() {
        submitted = true;
        const ordered = [];
        for (let i = 0; i < QUIZ_DATA.length; i++) {
            ordered.push(answers[i] !== undefined ? answers[i] : -1);
        }
        try {
            const resp = await fetch(`/api/quiz/${CHAPTER_ID}`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({answers: ordered, section_id: SECTION_ID})
            });
            const data = await resp.json();

            data.results.forEach((r, i) => {
                const question = document.querySelector(`.quiz-question[data-index="${i}"]`);
                const feedback = question.querySelector('.quiz-feedback');
                const options = question.querySelectorAll('.quiz-option');

                options.forEach((opt, j) => {
                    opt.classList.remove('border-accent', 'bg-accent-glow');
                    if (j === r.correct_answer) {
                        opt.classList.add('border-success', 'bg-success-bg');
                    } else if (j === answers[i] && !r.correct) {
                        opt.classList.add('border-danger', 'bg-danger-bg');
                    }
                    opt.style.pointerEvents = 'none';
                });

                feedback.classList.remove('hidden');
                if (r.correct) {
                    feedback.className = 'quiz-feedback mt-3 text-[13px] rounded-xl p-4 bg-success-bg text-success';
                    feedback.textContent = r.explanation;
                } else {
                    feedback.className = 'quiz-feedback mt-3 text-[13px] rounded-xl p-4 bg-danger-bg text-danger';
                    feedback.textContent = r.explanation;
                }
            });

            const result = document.getElementById('quiz-result');
            const scoreDisplay = document.getElementById('quiz-score-display');
            const scoreDetail = document.getElementById('quiz-score-detail');
            result.classList.remove('hidden');

            const correct = data.results.filter(r => r.correct).length;
            if (data.score >= 75) {
                result.className = 'mt-8 p-6 rounded-2xl text-center bg-success-bg border border-success/20';
                scoreDisplay.className = 'text-3xl font-bold text-success';
            } else {
                result.className = 'mt-8 p-6 rounded-2xl text-center bg-warning-bg border border-warning/20';
                scoreDisplay.className = 'text-3xl font-bold text-warning';
            }
            scoreDisplay.textContent = data.score + '%';
            scoreDetail.textContent = `${correct} of ${QUIZ_DATA.length} correct`;
        } catch (e) {
            console.error(e);
        }
    }

    const retryBtn = document.getElementById('btn-retry-quiz');
    if (retryBtn) {
        retryBtn.addEventListener('click', () => {
            submitted = false;
            Object.keys(answers).forEach(k => delete answers[k]);
            document.querySelectorAll('.quiz-option').forEach(btn => {
                btn.classList.remove('border-accent', 'bg-accent-glow', 'border-success', 'bg-success-bg', 'border-danger', 'bg-danger-bg');
                btn.classList.add('border-border-subtle');
                btn.style.pointerEvents = '';
            });
            document.querySelectorAll('.quiz-feedback').forEach(el => el.classList.add('hidden'));
            document.getElementById('quiz-result').classList.add('hidden');
        });
    }
});
