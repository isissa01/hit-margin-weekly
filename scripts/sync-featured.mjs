// Pull paid featured-job checkouts from Stripe into data/featured.json.
// Needs STRIPE_API_KEY: a restricted key with read access to Checkout Sessions only.
// Only public listing details are stored (the repo is public): no emails, names or payment ids.
// Usage: node scripts/sync-featured.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ROOT, loadConfig, loadEnv } from '../src/env.mjs';
import { FEATURED_DAYS, shortHash, isHttpUrl } from '../src/featured.mjs';

loadEnv();
const cfg = loadConfig();
const key = process.env.STRIPE_API_KEY;
if (!key) {
    console.error('STRIPE_API_KEY not set: skipping featured-job sync.');
    process.exit(0);
}
if (!cfg.stripePaymentLinkId) {
    console.error('config.stripePaymentLinkId not set: skipping featured-job sync.');
    process.exit(0);
}

const path = `${ROOT}/data/featured.json`;
const data = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, '')) : { listings: [] };
const known = new Set(data.listings.map((l) => l.ref));

async function* sessions() {
    let after = '';
    for (;;) {
        const q = new URLSearchParams({ payment_link: cfg.stripePaymentLinkId, status: 'complete', limit: '100' });
        if (after) q.set('starting_after', after);
        const res = await fetch(`https://api.stripe.com/v1/checkout/sessions?${q}`, { headers: { Authorization: `Bearer ${key}` } });
        if (!res.ok) throw new Error(`Stripe ${res.status}: ${(await res.text()).slice(0, 300)}`);
        const page = await res.json();
        yield* page.data;
        if (!page.has_more || !page.data.length) return;
        after = page.data.at(-1).id;
    }
}

const field = (s, re) => (s.custom_fields ?? []).find((f) => re.test(`${f.key} ${f.label?.custom ?? ''}`))?.text?.value?.trim() ?? '';
let added = 0;
for await (const s of sessions()) {
    if (s.payment_status !== 'paid') continue;
    const ref = shortHash(s.id);
    if (known.has(ref)) continue;
    const jobUrl = field(s, /link|url/i);
    const paidAt = new Date(s.created * 1000);
    const listing = {
        ref,
        paidAt: paidAt.toISOString(),
        expires: new Date(paidAt.getTime() + FEATURED_DAYS * 864e5).toISOString(),
        jobUrl,
        title: field(s, /title/i),
        company: s.customer_details?.business_name || s.collected_information?.business_name || '',
    };
    if (!isHttpUrl(jobUrl)) {
        listing.needsReview = 'Job link is not a valid URL. Fix jobUrl by hand.';
        console.error(`::warning::Featured purchase ${ref} has an invalid job link: "${jobUrl}"`);
    }
    data.listings.push(listing);
    known.add(ref);
    added++;
}
data.listings.sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt));
writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
const active = data.listings.filter((l) => Date.parse(l.expires) > Date.now()).length;
console.error(`Featured sync: ${added} new, ${active} active, ${data.listings.length} total.`);
