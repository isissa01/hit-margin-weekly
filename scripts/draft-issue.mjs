// Draft this week's issue into output/issues/<date>/ (issue.md, email.html, issue.json, REVIEW.md).
// If KIT_API_KEY is set, also creates the issue as an unscheduled DRAFT in Kit for approval.
// Usage: node scripts/draft-issue.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ROOT, loadConfig, loadEnv } from '../src/env.mjs';
import { draftStories, hiringSection, featuredJobs, renderMarkdown, renderEmailHtml, latestVideo } from '../src/issue.mjs';
import { createKitDraft } from '../src/kit.mjs';
import { loadFeatured, applyFeatured } from '../src/featured.mjs';

loadEnv();
const cfg = loadConfig();
const date = new Date().toISOString().slice(0, 10);
const news = JSON.parse(readFileSync(`${ROOT}/data/news.json`, 'utf8'));
const jobs = applyFeatured(JSON.parse(readFileSync(`${ROOT}/data/jobs.json`, 'utf8')).jobs, loadFeatured(ROOT));
const index = JSON.parse(readFileSync(`${ROOT}/data/hiring-index.json`, 'utf8'));

console.error(`Drafting from ${news.items.length} stories and ${jobs.length} jobs…`);
const ai = await draftStories(news.items, { maxStories: cfg.issue.maxStories });
const issue = {
    date,
    ...ai,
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
writeFileSync(`${dir}/email.html`, `<!doctype html><meta charset="utf-8"><title>${issue.subject}</title><body style="background:#faf7f2;padding:24px"><div style="background:#fff;padding:24px;max-width:660px;margin:auto;border-radius:12px">${html}</div></body>`);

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

let kit = null;
if (process.env.KIT_API_KEY) {
    kit = await createKitDraft({ subject: issue.subject, previewText: issue.previewText, html, description: `Hit Margin Weekly ${date}` });
    console.error(`Kit draft created (id ${kit.id}). Approve and schedule it in Kit.`);
} else {
    console.error('KIT_API_KEY not set: skipped creating the Kit draft.');
}
console.error(`\nDraft written to output/issues/${date}/  (${issue.stories.length} stories, ${issue.flags.length} flag(s))`);
console.error(`Subject: ${issue.subject}`);
