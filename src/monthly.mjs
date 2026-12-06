const monthOf = (date) => date.slice(0, 7);
const priorMonth = (month) => {
    const date = new Date(`${month}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - 1);
    return date.toISOString().slice(0, 7);
};

function countDepartments(jobs, coverage) {
    const counts = new Map();
    for (const j of jobs) {
        if (coverage && !coverage.has(j.c)) continue;
        const category = j.k || 'Other';
        counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return counts;
}

// Latest weekly snapshot per calendar month, not a count of all postings during the month.
// Comparisons need matching coverage in two consecutive, completed months.
export function monthlyHiring(history, now = new Date()) {
    const today = now.toISOString().slice(0, 10);
    const thisMonth = monthOf(today);
    const snapshots = new Map();
    for (const snap of [...history].sort((a, b) => a.date.localeCompare(b.date))) {
        if (snap.date <= today && (snap.coverage?.length || (snap.coverage == null && snap.jobs.length))) {
            snapshots.set(monthOf(snap.date), snap);
        }
    }
    const completed = [...snapshots.keys()].filter((month) => month < thisMonth);
    const latest = completed.at(-1);
    const current = snapshots.get(latest ?? thisMonth);
    if (!current) return null;
    const previous = latest && snapshots.get(priorMonth(latest));
    const observed = (snap) => new Set(snap.coverage ?? snap.jobs.map((j) => j.c));
    const currentCoverage = observed(current);
    const previousCoverage = previous ? observed(previous) : null;
    const shared = previousCoverage ? new Set([...currentCoverage].filter((slug) => previousCoverage.has(slug))) : null;
    const comparable = shared?.size > 0;
    const currentCounts = countDepartments(current.jobs, comparable ? shared : currentCoverage);
    const previousCounts = comparable ? countDepartments(previous.jobs, shared) : new Map();
    const rows = [...new Set([...currentCounts.keys(), ...previousCounts.keys()])].map((department) => {
        const open = currentCounts.get(department) ?? 0;
        const before = comparable ? previousCounts.get(department) ?? 0 : null;
        return { department, open, before, change: before === null ? null : open - before };
    }).sort((a, b) => b.open - a.open || a.department.localeCompare(b.department));
    return {
        date: current.date,
        previousDate: comparable ? previous.date : null,
        provisional: !latest,
        companies: comparable ? shared.size : currentCoverage.size,
        inferredCoverage: current.coverage == null || Boolean(comparable && previous.coverage == null),
        total: rows.reduce((sum, row) => sum + row.open, 0),
        rows,
    };
}

export function monthlyCsv(report) {
    const quote = (field) => `"${String(field ?? '').replace(/"/g, '""')}"`;
    const rows = report.rows.map((r) => [
        report.date, report.previousDate, report.companies, r.department, r.open, r.before, r.change,
    ].map(quote).join(','));
    return ['snapshot_date,previous_snapshot_date,companies_in_sample,department,open_postings,previous_open_postings,net_change', ...rows].join('\r\n') + '\r\n';
}
