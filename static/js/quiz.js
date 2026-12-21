document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('quiz-container');
    if (!container) return;

    const answers = {};
    let submitted = false;

    // Question nav dots
    document.querySelectorAll('.quiz-nav-dot').forEach(dot => {
        dot.addEventListener('click', () => {
            const idx = parseInt(dot.dataset.nav);
            const q = document.querySelector(`.quiz-question[data-index="${idx}"]`);
            if (q) q.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    });

    function updateNavDots() {
        document.querySelectorAll('.quiz-nav-dot').forEach(dot => {
            const idx = parseInt(dot.dataset.nav);
            if (idx in answers) {
                dot.classList.add('bg-accent/20', 'text-accent', 'border', 'border-accent/40');
                dot.classList.remove('bg-surface2', 'text-dim');
            } else {
                dot.classList.remove('bg-accent/20', 'text-accent', 'border', 'border-accent/40');
                dot.classList.add('bg-surface2', 'text-dim');
            }
        });
    }

    // Option click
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

            updateNavDots();

            // Show submit button when all answered
            if (Object.keys(answers).length === QUIZ_DATA.length) {
                document.getElementById('quiz-submit-wrap').classList.remove('hidden');
            }
        });
    });

    // Submit button
    const submitBtn = document.getElementById('btn-quiz-submit');
    if (submitBtn) {
        submitBtn.addEventListener('click', () => {
            if (submitted) return;
            submitQuiz();
        });
    }

    async function submitQuiz() {
        submitted = true;
        const submitWrap = document.getElementById('quiz-submit-wrap');
        if (submitWrap) submitWrap.classList.add('hidden');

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

                // Update nav dots with correct/incorrect
                const dot = document.querySelector(`.quiz-nav-dot[data-nav="${i}"]`);
                if (dot) {
                    dot.classList.remove('bg-accent/20', 'text-accent', 'border-accent/40');
                    if (r.correct) {
                        dot.classList.add('bg-success/20', 'text-success', 'border-success/40');
                    } else {
                        dot.classList.add('bg-danger/20', 'text-danger', 'border-danger/40');
                    }
                }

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
            const confidence = document.getElementById('quiz-confidence');
            result.classList.remove('hidden');

            const correct = data.results.filter(r => r.correct).length;
            const total = QUIZ_DATA.length;

            if (data.score >= 75) {
                result.className = 'mt-8 p-6 rounded-2xl text-center bg-success-bg border border-success/20';
                scoreDisplay.className = 'text-3xl font-bold text-success';
            } else {
                result.className = 'mt-8 p-6 rounded-2xl text-center bg-warning-bg border border-warning/20';
                scoreDisplay.className = 'text-3xl font-bold text-warning';
            }
            scoreDisplay.textContent = data.score + '%';
            scoreDetail.textContent = `${correct} of ${total} correct`;

            if (data.score === 100) {
                confidence.textContent = 'Perfect score! You\'ve mastered this topic.';
                confidence.className = 'text-[12px] text-success mt-2';
            } else if (data.score >= 75) {
                confidence.textContent = 'Great job! Move on or retry for a perfect score.';
                confidence.className = 'text-[12px] text-success/70 mt-2';
            } else if (data.score >= 50) {
                confidence.textContent = 'Good effort. Review the explanations and try again.';
                confidence.className = 'text-[12px] text-warning mt-2';
            } else {
                confidence.textContent = 'Consider re-reading the chapter before retrying.';
                confidence.className = 'text-[12px] text-danger/70 mt-2';
            }

            // Update tab badge
            const practiceTab = document.querySelector('.chapter-tab[data-tab="practice"]');
            if (practiceTab) {
                const existing = practiceTab.querySelector('.text-purple');
                if (existing) existing.textContent = data.score + '%';
                else practiceTab.insertAdjacentHTML('beforeend', `<span class="text-[10px] bg-purple-bg text-purple px-1.5 py-0.5 rounded-md font-medium flex-shrink-0">${data.score}%</span>`);
            }

            if (data.new_achievements && typeof showAchievementToasts === 'function') {
                showAchievementToasts(data.new_achievements);
            }

            if (typeof checkCompletion === 'function') checkCompletion();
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
            document.getElementById('quiz-submit-wrap').classList.add('hidden');

            // Reset nav dots
            document.querySelectorAll('.quiz-nav-dot').forEach(dot => {
                dot.classList.remove('bg-accent/20', 'text-accent', 'border-accent/40', 'bg-success/20', 'text-success', 'border-success/40', 'bg-danger/20', 'text-danger', 'border-danger/40', 'border');
                dot.classList.add('bg-surface2', 'text-dim');
            });
        });
    }
});
