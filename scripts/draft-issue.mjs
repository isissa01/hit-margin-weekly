// Draft this week's issue into output/issues/<date>/ (issue.md, email.html, issue.json, REVIEW.md).
// If KIT_API_KEY is set, creates the broadcast in Kit (auto-scheduled when --send or KIT_AUTO_SEND=true).
// Usage: node scripts/draft-issue.mjs [--send]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ROOT, loadConfig, loadEnv } from '../src/env.mjs';
import { draftStories, hiringSection, featuredJobs, renderMarkdown, renderEmailHtml, latestVideo } from '../src/issue.mjs';
import { createKitBroadcast } from '../src/kit.mjs';
import { loadFeatured, applyFeatured } from '../src/featured.mjs';

loadEnv();
const cfg = loadConfig();
const date = new Date().toISOString().slice(0, 10);
const news = JSON.parse(readFileSync(`${ROOT}/data/news.json`, 'utf8'));
const jobs = applyFeatured(JSON.parse(readFileSync(`${ROOT}/data/jobs.json`, 'utf8')).jobs, loadFeatured(ROOT));
const index = JSON.parse(readFileSync(`${ROOT}/data/hiring-index.json`, 'utf8'));

console.error(`Drafting from ${news.items.length} stories and ${jobs.length} jobs…`);
// Stories written on the PC (scripts/pc-daily.mjs) win if they're from today or yesterday; GitHub's cron can start hours late.
const storiesPath = `${ROOT}/data/stories.json`;
const written = existsSync(storiesPath) ? JSON.parse(readFileSync(storiesPath, 'utf8')) : null;
const fresh = written && Date.parse(date) - Date.parse(written.date) <= 864e5;
console.error(fresh ? `Using the stories written on ${written.date}.` : 'No fresh stories in the repo, writing them now.');
const ai = fresh ? written : await draftStories(news.items, { maxStories: cfg.issue.maxStories });
const issue = {
    ...ai,
    date,
    hiring: hiringSection(index, cfg.siteUrl),
    jobs: featuredJobs(jobs, cfg.issue.featuredJobs, cfg.siteUrl, jobs.filter((j) => j.featured)),
    totalJobs: jobs.length,
    video: null,
};
try {
    const v = await latestVideo(cfg.youtubeChannelId);
    if (v) issue.video = { title: v.title, url: v.url, oneLiner: cfg.latestVideo?.url === v.url ? cfg.latestVideo.oneLiner : '' };
} catch (err) {
    console.error(`Could not fetch the newest video: ${err.message}`);
}

const dir = `${ROOT}/output/issues/${date}`;
mkdirSync(dir, { recursive: true });
const md = renderMarkdown(issue, cfg);
const html = renderEmailHtml(issue, cfg);
writeFileSync(`${dir}/issue.json`, JSON.stringify(issue, null, 2));
writeFileSync(`${dir}/issue.md`, md);
writeFileSync(`${dir}/email.html`, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${issue.subject}</title><body style="margin:0;padding:0;background:#EFEBE1">${html}</body>`);

const review = [
    `# Review: ${issue.subject}`, '',
    `Preview text: ${issue.previewText}`, '',
    issue.flags.length ? '## ⚠️ Check before sending' : '## ✅ No automatic flags', '',
    ...issue.flags.map((f) => `- ${f}`), '',
    '## Checklist', '',
    '- [ ] Each story summary matches its source (click the links).',
    '- [ ] Subject line is accurate, not clickbait.',
    '- [ ] Nothing here would embarrass Hit Margin if it were wrong.',
    cfg.siteUrl.includes('pages.dev') ? '- [ ] NOTE: site URL is still the placeholder; job links will not work until the site is deployed.' : '',
].join('\n');
writeFileSync(`${dir}/REVIEW.md`, review);

const wantSend = process.argv.includes('--send') || process.env.KIT_AUTO_SEND === 'true';
const autoSend = wantSend && !issue.flags.length;
if (wantSend && !autoSend) console.error('Not sending by itself: the issue has flags to check. Saving a draft in Kit.');
let kit = null;
if (process.env.KIT_API_KEY) {
    const sendAt = autoSend ? new Date(Date.now() + 5 * 60_000).toISOString() : null;
    kit = await createKitBroadcast({ subject: issue.subject, previewText: issue.previewText, html, description: `Hit Margin Weekly ${date}`, sendAt });
    console.error(sendAt
        ? `Kit broadcast scheduled (id ${kit.id}) to send at ${sendAt}.`
        : `Kit draft created (id ${kit.id}). Approve and schedule it in Kit.`);
} else {
    console.error('KIT_API_KEY not set: skipped creating the Kit broadcast.');
}
console.error(`\nDraft written to output/issues/${date}/  (${issue.stories.length} stories, ${issue.flags.length} flag(s))`);
console.error(`Subject: ${issue.subject}`);
