function renderHeatmap(data) {
    const container = document.getElementById('activity-heatmap');
    if (!container) return;

    const activityMap = {};
    data.forEach(d => {
        activityMap[d.date] = (d.chapters_completed || 0) + (d.quizzes_taken || 0) + (d.code_runs || 0);
    });

    const today = new Date();
    container.innerHTML = '';

    for (let i = 89; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const count = activityMap[key] || 0;

        const cell = document.createElement('div');
        cell.className = 'aspect-square rounded-[3px] transition-colors duration-200 cursor-default';
        cell.title = `${key}: ${count} activities`;

        if (count === 0) cell.style.backgroundColor = '#27272a';
        else if (count <= 2) cell.style.backgroundColor = 'rgba(129, 140, 248, 0.25)';
        else if (count <= 5) cell.style.backgroundColor = 'rgba(129, 140, 248, 0.55)';
        else cell.style.backgroundColor = '#818cf8';

        container.appendChild(cell);
    }
}
