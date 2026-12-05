// Fetch and normalize jobs from public ATS job-board APIs (no auth, no scraping).

const UA = { 'User-Agent': 'HitMarginJobs/0.1 (games & entertainment job board; contact via site)' };

async function getJson(url, timeoutMs = 30000, retries = 2) {
    for (let attempt = 0; ; attempt++) {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { headers: UA, signal: controller.signal });
            if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
            if (!res.ok) return null;
            return await res.json();
        } catch (err) {
            if (attempt >= retries) throw err;
            await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
        } finally {
            clearTimeout(t);
        }
    }
}

async function pool(items, limit, fn) {
    const out = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (i < items.length) {
            const k = i++;
            out[k] = await fn(items[k]);
        }
    }));
    return out;
}

export function decodeEntities(s) {
    return String(s ?? '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
        .replace(/&amp;/g, '&');
}

const ALLOWED = new Set(['p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'h2', 'h3', 'h4', 'a', 'blockquote']);

/**
 * Keep basic formatting tags only; drop scripts, styles, attributes (except safe hrefs).
 * Whitelisted tags are rebuilt by us and parked as placeholders; everything else is then escaped,
 * so an unclosed tag ("<img src=x onerror=..." with no ">") or "<!--" ends up as harmless text.
 */
export function sanitizeHtml(html) {
    const kept = [];
    const keep = (s) => `\u0001${kept.push(s) - 1}\u0001`;
    const out = decodeEntities(html)
        .replace(/[\u0001]/g, '')
        .replace(/<(script|style|iframe|object|embed|form|noscript|template|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<\/?([a-z0-9]+)([^<>]*)>/gi, (m, tag, attrs) => {
            const t = tag.toLowerCase();
            const mapped = t === 'h1' ? 'h3' : t;
            if (!ALLOWED.has(mapped)) return t === 'div' || t === 'p' ? ' ' : '';
            if (m.startsWith('</')) return keep(`</${mapped}>`);
            if (mapped === 'a') {
                const href = /href\s*=\s*"(https?:\/\/[^"]+)"/i.exec(attrs)?.[1];
                return keep(href ? `<a href="${href.replace(/[&"'<>]/g, (c) => ({ '&': '&amp;', '"': '', "'": '', '<': '', '>': '' })[c])}" rel="nofollow noopener" target="_blank">` : '<a>');
            }
            return keep(`<${mapped}>`);
        })
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\u0001(\d+)\u0001/g, (_, i) => kept[Number(i)]);
    return out.replace(/(<p>\s*<\/p>|<br>\s*){2,}/g, '<br>').trim();
}

export function plainText(html, max = 300) {
    return decodeEntities(String(html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, max);
}

// ---------------------------------------------------------------------------

async function greenhouse(c) {
    const j = await getJson(`https://boards-api.greenhouse.io/v1/boards/${c.slug}/jobs?content=true`);
    return (j?.jobs ?? []).map((x) => ({
        rawId: String(x.id),
        title: x.title,
        location: x.location?.name ?? '',
        department: x.departments?.[0]?.name ?? '',
        employmentType: '',
        workplace: /remote/i.test(x.location?.name ?? '') ? 'remote' : '',
        postedAt: x.first_published ?? x.updated_at,
        updatedAt: x.updated_at,
        url: x.absolute_url,
        descriptionHtml: sanitizeHtml(x.content ?? ''),
    }));
}

async function lever(c) {
    const j = await getJson(`https://api.lever.co/v0/postings/${c.slug}?mode=json`);
    return (Array.isArray(j) ? j : []).map((x) => ({
        rawId: x.id,
        title: x.text,
        location: x.categories?.allLocations?.join(' · ') || x.categories?.location || '',
        department: x.categories?.team || x.categories?.department || '',
        employmentType: x.categories?.commitment ?? '',
        workplace: x.workplaceType ?? '',
        postedAt: x.createdAt ? new Date(x.createdAt).toISOString() : null,
        updatedAt: x.updatedAt ? new Date(x.updatedAt).toISOString() : null,
        url: x.hostedUrl,
        descriptionHtml: sanitizeHtml([x.description, ...(x.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), x.additional].filter(Boolean).join('')),
        salary: x.salaryRange ? { min: x.salaryRange.min, max: x.salaryRange.max, currency: x.salaryRange.currency, interval: x.salaryRange.interval } : null,
    }));
}

async function ashby(c) {
    const j = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${c.slug}?includeCompensation=true`);
    return (j?.jobs ?? []).filter((x) => x.isListed !== false).map((x) => ({
        rawId: x.id,
        title: x.title,
        location: [x.location, ...(x.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join(' · '),
        department: x.department || x.team || '',
        employmentType: x.employmentType ?? '',
        workplace: x.isRemote ? 'remote' : (x.workplaceType ?? '').toLowerCase(),
        postedAt: x.publishedAt,
        updatedAt: x.publishedAt,
        url: x.jobUrl,
        descriptionHtml: sanitizeHtml(x.descriptionHtml ?? ''),
        salaryText: x.compensation?.compensationTierSummary ?? null,
    }));
}

async function smartrecruiters(c) {
    const list = [];
    for (let offset = 0; offset < 2000; offset += 100) {
        const j = await getJson(`https://api.smartrecruiters.com/v1/companies/${c.slug}/postings?limit=100&offset=${offset}`);
        const page = j?.content ?? [];
        list.push(...page);
        if (page.length < 100) break;
    }
    // Descriptions come from the per-posting endpoint.
    const details = await pool(list, 6, (x) => getJson(`https://api.smartrecruiters.com/v1/companies/${c.slug}/postings/${x.id}`).catch(() => null));
    return list.map((x, k) => {
        const s = details[k]?.jobAd?.sections ?? {};
        const html = ['jobDescription', 'qualifications', 'additionalInformation']
            .map((key) => (s[key]?.text ? `<h3>${s[key].title ?? ''}</h3>${s[key].text}` : ''))
            .join('');
        return {
            rawId: x.id,
            title: x.name,
            location: x.location?.fullLocation || [x.location?.city, x.location?.country?.toUpperCase()].filter(Boolean).join(', '),
            department: x.department?.label ?? x.function?.label ?? '',
            employmentType: x.typeOfEmployment?.label ?? '',
            workplace: x.location?.remote ? 'remote' : (x.location?.hybrid ? 'hybrid' : ''),
            postedAt: x.releasedDate,
            updatedAt: x.releasedDate,
            url: details[k]?.postingUrl || `https://jobs.smartrecruiters.com/${c.slug}/${x.id}`,
            descriptionHtml: sanitizeHtml(html),
        };
    });
}

async function workable(c) {
    const j = await getJson(`https://apply.workable.com/api/v1/widget/accounts/${c.slug}?details=true`);
    return (j?.jobs ?? []).map((x) => ({
        rawId: x.shortcode,
        title: x.title,
        location: [x.city, x.state, x.country].filter(Boolean).join(', '),
        department: x.department ?? '',
        employmentType: x.employment_type ?? '',
        workplace: x.telecommuting ? 'remote' : '',
        postedAt: x.published_on ?? x.created_at,
        updatedAt: x.published_on ?? x.created_at,
        url: x.url ?? x.shortlink,
        descriptionHtml: sanitizeHtml(x.description ?? ''),
    }));
}

const ADAPTERS = { greenhouse, lever, ashby, smartrecruiters, workable };

// ---------------------------------------------------------------------------

const CATEGORY_RULES = [
    ['Internships & Early Career', /\b(intern|internship|graduate|apprentice|apprentissage|alternance|co-?op|stagiaire|stage|fellowship)\b/i],
    ['QA & Testing', /\b(qa|quality assurance|tester|test (engineer|analyst)|localization qa|lqa|assurance qualit)/i],
    ['Localization', /\b(locali[sz]ation|locali[sz]ation|translator|translation|language (manager|specialist)|linguist|localisation|traduct)/i],
    ['Product Management', /\b(product manag|product management|director of product|product (owner|lead|director)|head of product|vp,? product|title management|proposition strategy|live ?ops)/i],
    ['Art & Animation', /\b(artist|animator|animat|illustrat|concept|vfx|technical artist|rigger|lighting|texture|3d|2d|character|environment art|art director|cinematic|modeleu|modeler|biomes)/i],
    ['Audio', /\b(audio|sound|composer|music supervisor|voice)\b/i],
    ['Writing & Narrative', /\b(writer|narrative|editor|copywriter|editorial|journalist|reporter|story)/i],
    ['Game & Product Design', /\b(game designer|level designer|designer|design lead|ux|ui|user experience|product design)/i],
    ['Production & Project Management', /\b(producer|production|project manager|program manager|scrum|delivery)/i],
    ['Engineering', /\b(engineer|programmer|programmeu|developer|d[eé]veloppeu|software|devops|sre|architect|tools|gameplay|backend|frontend|full[- ]?stack|security|infrastructure|tech lead|technical director|c\+\+|ia\b)/i],
    ['Data & Analytics', /\b(data|analyst|analytics|scientist|machine learning|\bai\b|research)/i],
    ['Marketing & Community', /\b(marketing|brand|community|social|influencer|content|pr\b|public relations|communications|creative|growth|seo|ugc|campagne|campaign)/i],
    ['Business, Sales & Partnerships', /\b(sales|account (executive|manager)|partner|partnership|business development|business strateg|strategist|commercial|go-to-market|merchandis|e-?commerce|franchise|bd\b|ad sales|licensing|integration manager|esports|investor|capital|membership|approvals|store promotions|publishing)/i],
    ['Finance & Legal', /\b(finance|financial|accountant|comptable|accounting|controller|audit|tax|legal|counsel|attorney|paralegal|treasury|payroll|fp&a|sourcing|procurement|supplier)/i],
    ['People & Operations', /\b(recruit|talent|people|hr\b|human resources|operations|office|facilities|admin|executive assistant|workplace|receptionist|leave specialist|total rewards|n[eé]gociations collectives|club host|problem management|coordinat)/i],
    ['Customer & Player Support', /\b(support|player experience|customer|community support|moderat)/i],
];

export function categorize(title, department = '') {
    const text = `${title} ${department}`;
    for (const [cat, re] of CATEGORY_RULES) if (re.test(title)) return cat;
    for (const [cat, re] of CATEGORY_RULES) if (re.test(text)) return cat;
    return 'Other';
}

/** "Join our talent network", "Don't see your dream job?", "General application" are not real openings. */
export function isPlaceholder(title) {
    return /talent (network|community|pool)|future (opportunities|openings)|dream job|general (application|interest)|open application|spontaneous application|candidature spontan/i.test(title);
}

export function slugify(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
}

export function companySlug(c) {
    return slugify(c.name);
}

/** Fetch every company's jobs. Failures are reported per company, never fatal. */
export async function fetchAllJobs(companies, { concurrency = 6, log = console.error } = {}) {
    const results = await pool(companies, concurrency, async (c) => {
        try {
            const raw = await ADAPTERS[c.ats](c);
            const cs = companySlug(c);
            const jobs = raw.filter((j) => j.title && /^https?:\/\//i.test(String(j.url ?? '')) && !isPlaceholder(j.title)).map((j) => ({
                id: `${c.ats}-${c.slug}-${j.rawId}`.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                company: c.name,
                companySlug: cs,
                companySite: c.site,
                sector: c.sector,
                ats: c.ats,
                title: j.title.replace(/\s+/g, ' ').trim(),
                category: categorize(j.title, j.department),
                department: j.department,
                location: j.location || 'Not specified',
                workplace: j.workplace || (/remote/i.test(j.location) ? 'remote' : ''),
                employmentType: j.employmentType,
                postedAt: j.postedAt ? new Date(j.postedAt).toISOString() : null,
                updatedAt: j.updatedAt ? new Date(j.updatedAt).toISOString() : null,
                url: j.url,
                descriptionHtml: j.descriptionHtml,
                salary: j.salary ?? null,
                salaryText: j.salaryText ?? null,
            }));
            log(`  ${c.name.padEnd(32)} ${String(jobs.length).padStart(4)} jobs`);
            return { company: c, jobs, error: null };
        } catch (err) {
            log(`  ${c.name.padEnd(32)} FAILED: ${err.message}`);
            return { company: c, jobs: [], error: err.message };
        }
    });
    return results;
}
