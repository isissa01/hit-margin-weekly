// Audit the tool counts behind /tools/: top tools per department, plus sample matched snippets for spot checks.
// Usage: node scripts/tools-report.mjs [toolId ...]   (with tool ids, prints up to 8 matched snippets for each)
import { readFileSync } from 'node:fs';
import { ROOT } from '../src/env.mjs';
import { TOOLS, computeToolStats, jobToolText } from '../src/tools.mjs';

const jobs = JSON.parse(readFileSync(`${ROOT}/data/jobs.json`, 'utf8')).jobs;
const stats = computeToolStats(jobs);
const ids = process.argv.slice(2);

if (!ids.length) {
    const line = (r) => `${r.tool.name} ${r.count} (${r.pct.toFixed(1)}%)`;
    console.log(`OVERALL ${stats.overall.total} jobs: ${stats.overall.tools.slice(0, 30).map(line).join(' | ')}\n`);
    for (const [cat, s] of Object.entries(stats.byCategory).sort((a, b) => b[1].total - a[1].total)) {
        console.log(`${cat} (${s.total} jobs, ${s.tools.length} tools >=3): ${s.tools.slice(0, 15).map(line).join(' | ')}\n`);
    }
    const unused = TOOLS.filter((t) => !stats.overall.tools.some((r) => r.tool.id === t.id)).map((t) => t.id);
    console.log(`Tools under 3 mentions overall: ${unused.join(', ')}`);
} else {
    for (const id of ids) {
        const t = TOOLS.find((x) => x.id === id);
        const hits = jobs.filter((j) => stats.jobTools.get(j.id).includes(id));
        console.log(`\n== ${t.name}: ${hits.length} jobs`);
        const byCo = {};
        for (const j of hits) byCo[j.company] = (byCo[j.company] ?? 0) + 1;
        console.log('  by company:', JSON.stringify(byCo));
        for (const j of hits.filter((_, i) => i % Math.max(1, Math.floor(hits.length / 8)) === 0).slice(0, 8)) {
            let text = jobToolText(j, stats.boiler.get(j.companySlug));
            for (const re of t.strip ?? []) text = text.replace(re, ' ');
            const re = t.patterns.find((p) => p.test(text));
            const m = text.match(new RegExp(re.source, re.flags.replace('g', '')));
            const at = m.index;
            console.log(`  [${j.company} | ${j.category} | ${j.title}] …${text.slice(Math.max(0, at - 70), at + 70).replace(/\s+/g, ' ')}…`);
        }
    }
}
