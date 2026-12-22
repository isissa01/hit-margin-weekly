// Runs every morning on the PC (scheduled task "Hit Margin Daily"), where Claude and Codex are signed in.
// Every day: draft one article and open a pull request. Tuesdays: also write the newsletter stories and push them.
// GitHub Actions still builds the site and creates and sends the issue in Kit.
// Only for its own clone: it resets the folder to origin/main. Usage: node scripts/pc-daily.mjs [--stories] [--no-article]
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT } from '../src/env.mjs';

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true, ...opts }).trim();
const node = (script, args = [], env = {}) => run(process.execPath, [`scripts/${script}`, ...args], { env: { ...process.env, ...env } });
const reset = () => { run('git', ['checkout', '-qf', 'main']); run('git', ['fetch', '-q', 'origin']); run('git', ['reset', '-q', '--hard', 'origin/main']); run('git', ['clean', '-fdq', 'data', 'content']); };
const today = new Date().toISOString().slice(0, 10);
let failed = false;
const step = (name, fn) => { try { fn(); console.log(`${name}: done`); } catch (err) { failed = true; console.error(`${name}: FAILED ${err.message}`); } };

if (!/hit-margin-runner/.test(ROOT)) throw new Error('Run this only in the hit-margin-runner clone: it discards local changes.');
reset();

if (process.argv.includes('--stories') || new Date().getDay() === 2) step('newsletter stories', () => {
    node('fetch-news.mjs');
    node('write-stories.mjs');
    run('git', ['add', 'data/stories.json']);
    run('git', ['commit', '-qm', `Newsletter stories: ${today}`]);
    run('git', ['push', '-q', 'origin', 'main']);
});

if (!process.argv.includes('--no-article')) step('article', () => {
    reset();
    const open = JSON.parse(run('gh', ['pr', 'list', '--state', 'open', '--label', 'article', '--limit', '100', '--json', 'body,headRefName']));
    if (open.some((p) => p.headRefName.startsWith(`article/${today}-`))) return console.log('Today already has an article PR.');
    node('fetch-jobs.mjs', ['--no-index']);
    node('draft-article.mjs', [], { SKIP_SUBJECTS: open.map((p) => /^Subject: (.+)$/m.exec(p.body)?.[1].trim()).filter(Boolean).join(',') });
    const meta = JSON.parse(readFileSync(`${ROOT}/output/article-meta.json`, 'utf8'));
    const file = meta.file.slice(meta.file.indexOf('content/'));
    const branch = `article/${today}-${basename(file, '.md').slice(11, 60)}`;
    run('git', ['checkout', '-qB', branch]);
    run('git', ['add', file]);
    run('git', ['commit', '-qm', `Article draft: ${meta.title}`]);
    run('git', ['push', '-qu', 'origin', branch]);
    run('gh', ['pr', 'create', '--base', 'main', '--head', branch, '--title', `Article: ${meta.title}`, '--body-file', 'output/article-pr.md', '--label', meta.flags ? 'article,needs-check' : 'article']);
});
reset();
process.exit(failed ? 1 : 0);
