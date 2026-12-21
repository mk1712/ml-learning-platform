function renderHeatmap(data) {
    const container = document.getElementById('activity-heatmap');
    if (!container) return;

    const activityMap = {};
    data.forEach(d => {
        activityMap[d.date] = (d.chapters_completed || 0) + (d.quizzes_taken || 0) + (d.code_runs || 0);
    });

    const today = new Date();
    const dayNames = ['Mon', '', 'Wed', '', 'Fri', '', ''];

    // Calendar-aligned: 13 weeks (91 days), columns = weeks, rows = days (Mon-Sun)
    const weeks = 13;
    const endDate = new Date(today);
    const endDay = endDate.getDay(); // 0=Sun, 1=Mon...
    // Go to end of this week (Sunday)
    endDate.setDate(endDate.getDate() + (6 - endDay));

    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - (weeks * 7 - 1));

    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = `24px repeat(${weeks}, 1fr)`;
    grid.style.gridTemplateRows = 'repeat(7, 1fr)';
    grid.style.gap = '3px';

    // Build cells day-by-day (row = day of week, col = week)
    for (let row = 0; row < 7; row++) {
        // Day label
        const label = document.createElement('div');
        label.className = 'text-[10px] text-dim flex items-center';
        label.textContent = dayNames[row];
        grid.appendChild(label);

        for (let col = 0; col < weeks; col++) {
            const dayOffset = col * 7 + row;
            const d = new Date(startDate);
            d.setDate(d.getDate() + dayOffset);
            const key = d.toISOString().slice(0, 10);
            const count = activityMap[key] || 0;

            const cell = document.createElement('div');
            cell.style.borderRadius = '3px';
            cell.style.aspectRatio = '1';
            cell.className = 'transition-colors duration-200 cursor-default';

            if (d > today) {
                cell.style.backgroundColor = 'transparent';
            } else if (count === 0) {
                cell.style.backgroundColor = '#27272a';
            } else if (count <= 2) {
                cell.style.backgroundColor = 'rgba(129, 140, 248, 0.25)';
            } else if (count <= 5) {
                cell.style.backgroundColor = 'rgba(129, 140, 248, 0.55)';
            } else {
                cell.style.backgroundColor = '#818cf8';
            }

            const dateStr = d.toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
            cell.title = `${dateStr}: ${count} activities`;
            grid.appendChild(cell);
        }
    }

    container.appendChild(grid);

    // Weekly summary
    const summaryEl = document.getElementById('weekly-summary');
    if (summaryEl) {
        const thisWeekStart = new Date(today);
        thisWeekStart.setDate(today.getDate() - today.getDay() + 1);
        let weekTotal = 0;
        for (let i = 0; i < 7; i++) {
            const d = new Date(thisWeekStart);
            d.setDate(d.getDate() + i);
            const key = d.toISOString().slice(0, 10);
            weekTotal += activityMap[key] || 0;
        }
        summaryEl.textContent = `This week: ${weekTotal} activities`;
    }
}
