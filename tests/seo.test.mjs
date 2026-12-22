import { emptiedFeeds } from '../src/snapshots.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceDate, jobIsOpen, jobLastModified, makeSitemap } from '../src/seo.mjs';
import { buildSite, jobMarkupOk, jobPostingLd } from '../src/site.mjs';
import { jobPath } from '../src/paths.mjs';
import { monthlyHiring, monthlyCsv } from '../src/monthly.mjs';
import { inline } from '../src/markdown.mjs';

const now = new Date('2026-12-06T12:00:00Z');
const job = {
    id: 'abc', title: 'Tools Engineer', company: 'Studio', companySlug: 'studio', location: 'Seattle, WA, United States',
    url: 'https://example.org/careers/abc', postedAt: '2026-10-15', updatedAt: '2026-11-28T08:00:00Z',
    descriptionHtml: '<p>Build tools for the art department.</p>',
};

test('article links only receive sponsored attributes when explicitly marked', () => {
    assert.equal(
        inline('[Course](https://example.org/?ref=test){sponsored}'),
        '<a href="https://example.org/?ref=test" rel="sponsored nofollow noopener" target="_blank">Course</a>',
    );
    assert.equal(inline('[Docs](https://example.org)'), '<a href="https://example.org" rel="noopener" target="_blank">Docs</a>');
    assert.equal(inline('[Jobs](/jobs/)'), '<a href="/jobs/">Jobs</a>');
});

test('job schema uses a source deadline or leaves the property out', () => {
    const cfg = { siteUrl: 'https://thehitmargin.com' };
    assert.equal(jobMarkupOk(job, now), true);
    assert.equal(JSON.parse(JSON.stringify(jobPostingLd(job, cfg))).validThrough, undefined);
    assert.equal(jobPostingLd({ ...job, validThrough: '2027-01-03' }, cfg).validThrough, '2027-01-03');
    assert.equal(jobMarkupOk({ ...job, validThrough: '2026-12-05' }, now), false);
    assert.equal(jobMarkupOk({ ...job, postedAt: null }, now), false);
    assert.equal(jobMarkupOk({ ...job, descriptionHtml: '<p> </p>' }, now), false);
    assert.equal(jobIsOpen({ ...job, validThrough: '2026-12-06' }, now), true);
    assert.equal(jobIsOpen({ ...job, validThrough: '2026-12-06T11:00:00Z' }, now), false);
});

test('sitemap dates are optional, scoped to the URL and drawn from known dates', () => {
    assert.equal(sourceDate('2026-02-31'), null);
    assert.equal(jobLastModified(job, now), '2026-11-28T08:00:00Z');
    assert.equal(jobLastModified({ ...job, updatedAt: '2027-01-01' }, now), job.postedAt);
    const dates = new Map([['/jobs/studio.html', jobLastModified(job, now)], ['/articles/a.html', '2026-11-15']]);
    const sitemap = makeSitemap(['/', '/jobs/studio.html', '/articles/a.html', '/404.html'], (p) => `https://example.org${p}`, (s) => s, dates);
    assert.match(sitemap, /<loc>https:\/\/example\.org\/<\/loc><\/url>/);
    assert.match(sitemap, /studio\.html<\/loc><lastmod>2026-11-28T08:00:00Z/);
    assert.match(sitemap, /a\.html<\/loc><lastmod>2026-11-15/);
    assert.doesNotMatch(sitemap, /404\.html/);
});

const snap = (date, coverage, postings) => ({ date, coverage, jobs: postings.map(([c, k]) => ({ c, k })) });

test('monthly report labels the first partial month and never invents change', () => {
    const baseline = monthlyHiring([snap('2026-12-05', null, [['a', 'Art'], ['b', 'Engineering']])], now);
    assert.equal(baseline.provisional, true);
    assert.equal(baseline.previousDate, null);
    assert.equal(baseline.companies, 2);
    assert.equal(baseline.inferredCoverage, true);
    assert.equal(baseline.rows[0].change, null);
    assert.match(monthlyCsv(baseline), /"2026-12-05","","2","Art","1","",""/);
});

test('monthly changes compare the latest usable snapshots of adjacent completed months using common coverage', () => {
    const report = monthlyHiring([
        snap('2026-10-20', ['a'], [['a', 'Engineering']]),
        snap('2026-10-27', ['a', 'zero', 'missing'], [['a', 'Art'], ['a', 'Engineering'], ['missing', 'Art']]),
        snap('2026-11-24', ['a', 'zero', 'new'], [['a', 'Art'], ['a', 'Art'], ['new', 'Engineering']]),
        snap('2026-11-29', [], []),
        snap('2026-12-05', ['a'], [['a', 'QA']]),
    ], now);
    assert.equal(report.date, '2026-11-24');
    assert.equal(report.previousDate, '2026-10-27');
    assert.equal(report.companies, 2);
    assert.equal(report.total, 2);
    assert.deepEqual(report.rows, [
        { department: 'Art', open: 2, before: 1, change: 1 },
        { department: 'Engineering', open: 0, before: 1, change: -1 },
    ]);
    assert.equal(monthlyHiring([snap('2026-09-20', ['a'], []), snap('2026-11-24', ['a'], [])], now).previousDate, null);
});

test('the build drops expired jobs from the filesystem and sitemap and links the report', (t) => {
    const outDir = mkdtempSync(join(tmpdir(), 'hit-margin-site-test-'));
    t.after(() => rmSync(outDir, { recursive: true, force: true }));
    const current = { ...job, companySite: 'example.org', category: 'Engineering', sector: 'games' };
    const closed = { ...current, id: 'expired', title: 'Closed opening', validThrough: '2026-12-05' };
    buildSite({
        jobs: [current, closed], companies: [],
        index: { date: '2026-12-05', baseline: true, totalOpen: 1, rows: [] },
        cfg: { siteUrl: 'https://example.org', youtubeChannelUrl: 'https://example.org/channel', issue: {} },
        outDir, now, history: [snap('2026-12-05', ['studio'], [['studio', 'Engineering']])],
    });
    const read = (path) => readFileSync(join(outDir, path), 'utf8');
    assert.equal(existsSync(join(outDir, jobPath(closed))), false);
    assert.doesNotMatch(read('sitemap.xml'), /closed-opening/);
    assert.match(read('sitemap.xml'), /monthly-hiring-report\.html<\/loc><lastmod>2026-12-05/);
    assert.match(read('hiring-index.html'), /href="\/monthly-hiring-report\.html"/);
    assert.doesNotMatch(read(jobPath(current)), /"validThrough"/);
});

test('a feed that comes back empty is not reported as job cuts', () => {
    const prev = [...Array(12)].map((_, i) => ({ id: `s${i}`, c: 'spotify' })).concat([{ id: 'x', c: 'small' }]);
    assert.deepEqual(emptiedFeeds([{ id: 'r', c: 'roku' }], prev), ['spotify']);
});