// Best-effort country detection from free-text job locations (for Google JobPosting markup).

const US_STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
const US_STATE_NAMES = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/i;
const US_CITIES = /\b(los angeles|san francisco|san mateo|santa monica|seattle|redmond|bellevue|austin|new york|nyc|brooklyn|chicago|boston|san diego|irvine|playa vista|burbank|culver city|novato|san jose|sunnyvale|denver|atlanta|miami|bay area|portland|raleigh|baltimore|hunt valley|dallas|plano|frisco|madison|salt lake)\b/i;

const COUNTRIES = [
    ['US', /\b(united states|usa|u\.s\.a?\.?|\bus\b)(?![a-z])/i],
    ['CA', /\b(canada|montr[eé]al|qu[eé]bec|toronto|vancouver|ottawa|london, on|waterloo|calgary|halifax|\bqc\b|\bon\b, canada|\bbc\b, canada)\b/i],
    ['GB', /\b(united kingdom|\buk\b|england|scotland|wales|london|guildford|leamington|manchester|edinburgh|dundee|brighton|sheffield|cambridge, uk)\b/i],
    ['IE', /\b(ireland|dublin|cork|galway)\b/i],
    ['FR', /\b(france|paris|lyon|montpellier|annecy|bordeaux|montreuil|saint-mand[eé])\b/i],
    ['DE', /\b(germany|deutschland|berlin|munich|m[uü]nchen|hamburg|d[uü]sseldorf|frankfurt|cologne|k[oö]ln|mainz)\b/i],
    ['NL', /\b(netherlands|amsterdam|rotterdam|utrecht)\b/i],
    ['BE', /\b(belgium|ghent|gent|brussels)\b/i],
    ['SE', /\b(sweden|stockholm|malm[oö]|gothenburg|g[oö]teborg|uppsala)\b/i],
    ['FI', /\b(finland|helsinki|espoo)\b/i],
    ['DK', /\b(denmark|copenhagen)\b/i],
    ['NO', /\b(norway|oslo)\b/i],
    ['PL', /\b(poland|warsaw|warszawa|krak[oó]w|wroc[lł]aw|katowice|rzesz[oó]w)\b/i],
    ['CZ', /\b(czech|prague|praha|brno)\b/i],
    ['RO', /\b(romania|bucharest|cluj)\b/i],
    ['RS', /\b(serbia|belgrade|novi sad)\b/i],
    ['ES', /\b(spain|madrid|barcelona|valencia|m[aá]laga)\b/i],
    ['PT', /\b(portugal|lisbon|lisboa|porto)\b/i],
    ['IT', /\b(italy|milan|milano|rome|roma)\b/i],
    ['CH', /\b(switzerland|zurich|z[uü]rich|geneva|lausanne)\b/i],
    ['AT', /\b(austria|vienna|wien)\b/i],
    ['CY', /\b(cyprus|limassol|nicosia)\b/i],
    ['AM', /\b(armenia|yerevan)\b/i],
    ['GE', /\b(georgia, tbilisi|tbilisi)\b/i],
    ['TR', /\b(turkey|t[uü]rkiye|istanbul)\b/i],
    ['AE', /\b(uae|united arab emirates|dubai|abu dhabi)\b/i],
    ['SA', /\b(saudi|riyadh)\b/i],
    ['IL', /\b(israel|tel aviv|herzliya)\b/i],
    ['IN', /\b(india|bangalore|bengaluru|pune|hyderabad|mumbai|chennai|delhi|gurgaon|gurugram|noida)\b/i],
    ['JP', /\b(japan|tokyo|osaka|kyoto)\b|東京|日本/i],
    ['KR', /\b(korea|seoul|pangyo|seongnam)\b|서울|판교/i],
    ['CN', /\b(china|shanghai|beijing|shenzhen|chengdu|guangzhou|hangzhou)\b|上海|北京/i],
    ['HK', /\b(hong kong)\b/i],
    ['TW', /\b(taiwan|taipei)\b/i],
    ['SG', /\b(singapore)\b/i],
    ['PH', /\b(philippines|manila)\b/i],
    ['MY', /\b(malaysia|kuala lumpur)\b/i],
    ['TH', /\b(thailand|bangkok)\b/i],
    ['VN', /\b(vietnam|ho chi minh|hanoi)\b/i],
    ['ID', /\b(indonesia|jakarta)\b/i],
    ['AU', /\b(australia|sydney|melbourne|brisbane|perth)\b/i],
    ['NZ', /\b(new zealand|auckland|wellington)\b/i],
    ['BR', /\b(brazil|brasil|s[aã]o paulo|rio de janeiro)\b/i],
    ['MX', /\b(mexico|m[eé]xico|cdmx|guadalajara|monterrey)\b/i],
    ['AR', /\b(argentina|buenos aires)\b/i],
    ['CL', /\b(chile|santiago)\b/i],
    ['CO', /\b(colombia|bogot[aá]|medell[ií]n)\b/i],
    ['ZA', /\b(south africa|cape town|johannesburg)\b/i],
    ['EG', /\b(egypt|cairo)\b/i],
];

/** Returns { country (ISO-2) | null, remote: boolean, locality: string } */
export function parseLocation(text, workplace = '') {
    const s = String(text ?? '');
    const remote = /remote|anywhere|work from home|t[eé]l[eé]travail/i.test(`${s} ${workplace}`);
    let country = null;
    for (const [code, re] of COUNTRIES) if (re.test(s)) { country = code; break; }
    // Mexico City contains "Mexico"; "New Mexico" is a US state.
    if (country === 'MX' && /new mexico/i.test(s)) country = 'US';
    if (!country) {
        const stateAbbr = /,\s*([A-Z]{2})\b/.exec(s)?.[1];
        if ((stateAbbr && US_STATES.includes(stateAbbr)) || US_STATE_NAMES.test(s) || US_CITIES.test(s)) country = 'US';
    }
    const locality = s.split(/[·;|]/)[0].split(',')[0].replace(/remote/i, '').replace(/[-–(]\s*$/, '').trim();
    return { country, remote, locality: locality || null };
}
