// Probe public ATS job-board APIs for candidate games & entertainment companies.
// Usage: node scripts/probe-ats.mjs > data/probe-results.json
// Only free, public, unauthenticated endpoints are used.

const candidates = {
    // name: [slug variants to try]
    'Riot Games': ['riotgames'], 'Epic Games': ['epicgames'], 'Bungie': ['bungie'], 'Roblox': ['roblox'],
    'Unity': ['unity3d', 'unity'], 'Niantic': ['niantic', 'nianticlabs'], 'Discord': ['discord'],
    'Scopely': ['scopely'], 'Jam City': ['jamcity'], 'Zynga': ['zynga'], 'Take-Two Interactive': ['taketwo', 'take2', 'taketwointeractive'],
    '2K': ['2k', '2kgames'], 'Sony Interactive Entertainment': ['sonyinteractiveentertainmentglobal', 'sie', 'sonyinteractive'],
    'Ubisoft': ['ubisoft2', 'ubisoft'], 'CD PROJEKT RED': ['cdprojekt', 'CDPROJEKTRED', 'cdprojektred'], 'Supercell': ['supercell'],
    'King': ['king', 'kingcom'], 'Playtika': ['playtika'], 'Rovio': ['rovio'], 'Kabam': ['kabam'], 'Gearbox': ['gearbox', 'gearboxsoftware'],
    'Larian Studios': ['larian', 'larianstudios'], 'Hi-Rez Studios': ['hirezstudios', 'hirez'], 'Devolver Digital': ['devolver', 'devolverdigital'],
    'Annapurna': ['annapurna', 'annapurnainteractive'], 'Behaviour Interactive': ['behaviour', 'behaviourinteractive'],
    'Keywords Studios': ['keywordsstudios', 'keywords'], 'Splash Damage': ['splashdamage'], 'Frontier Developments': ['frontier', 'frontierdevelopments'],
    'Sumo Digital': ['sumodigital', 'sumogroup'], 'IO Interactive': ['iointeractive', 'ioi'], 'Paradox Interactive': ['paradoxinteractive', 'paradox'],
    'Embark Studios': ['embarkstudios', 'embark'], 'Remedy Entertainment': ['remedy', 'remedyentertainment'], 'People Can Fly': ['peoplecanfly'],
    'Wizards of the Coast': ['wizardsofthecoast', 'wotc'], 'Activision Blizzard': ['activisionblizzard', 'blizzard'],
    'Electronic Arts': ['ea', 'electronicarts'], 'Bandai Namco': ['bandainamco', 'bandainamcoentertainment'], 'SEGA': ['sega', 'segaamerica'],
    'Square Enix': ['squareenix'], 'Valve': ['valve'], 'Mojang': ['mojang'], 'Respawn': ['respawn'], 'Naughty Dog': ['naughtydog'],
    'Insomniac Games': ['insomniac', 'insomniacgames'], 'Bethesda': ['bethesda', 'zenimax'], 'Avalanche Studios': ['avalanchestudios', 'avalanche'],
    'Moon Studios': ['moonstudios'], 'Thatgamecompany': ['thatgamecompany'], 'Mythical Games': ['mythicalgames', 'mythical'],
    'Netmarble': ['netmarble'], 'NCSoft': ['ncsoft', 'ncwest'], 'Nexon': ['nexon', 'nexonamerica'], 'Krafton': ['krafton'], 'Tencent Games': ['tencentgames'],
    'Twitch': ['twitch'], 'Xsolla': ['xsolla'], 'Overwolf': ['overwolf'], 'Mobalytics': ['mobalytics'], 'Fandom': ['fandom', 'wikia'],
    'Playstation Studios': ['playstation'], 'Netflix Games': ['netflix'], 'Hasbro': ['hasbro'], 'Pokemon Company International': ['pokemon', 'thepokemoncompanyinternational', 'pokemoncompany'],
    'Nintendo of America': ['nintendo'], 'Xbox': ['xbox'], 'Moonton': ['moonton'], 'Miniclip': ['miniclip'], 'Glu Mobile': ['glumobile'],
    'Big Fish Games': ['bigfishgames'], 'Pocket Gems': ['pocketgems'], 'Wargaming': ['wargaming'], 'Funcom': ['funcom'], 'Techland': ['techland'],
    'Ninja Theory': ['ninjatheory'], 'Firaxis': ['firaxis'], 'Turtle Rock Studios': ['turtlerockstudios', 'turtlerock'], 'Certain Affinity': ['certainaffinity'],
    'Treyarch': ['treyarch'], 'Crystal Dynamics': ['crystaldynamics'], 'Eidos Montreal': ['eidosmontreal'], 'Digital Extremes': ['digitalextremes'],
    'Grinding Gear Games': ['grindinggeargames'], 'Hypixel Studios': ['hypixel'], 'Second Dinner': ['seconddinner'], 'Moonshot Games': ['moonshotgames'],
    'Dreamhaven': ['dreamhaven'], 'Bonfire Studios': ['bonfirestudios', 'bonfire'], 'Frost Giant Studios': ['frostgiant', 'frostgiantstudios'],
    'Theorycraft Games': ['theorycraftgames', 'theorycraft'], 'Singularity 6': ['singularity6'], 'Wildlight Entertainment': ['wildlight', 'wildlightentertainment'],
    'Fortis Games': ['fortisgames', 'fortis'], 'Probably Monsters': ['probablymonsters'], 'Gardens': ['gardens'], 'Owlchemy Labs': ['owlchemylabs'],
    // Film / TV / streaming / music
    'A24': ['a24', 'a24films'], 'Legendary Entertainment': ['legendary', 'legendaryentertainment'], 'Skydance': ['skydance', 'skydancemedia'],
    'Lionsgate': ['lionsgate'], 'AMC Networks': ['amcnetworks'], 'Spotify': ['spotify'], 'Roku': ['roku'], 'Crunchyroll': ['crunchyroll'],
    'Wondery': ['wondery'], 'Vox Media': ['voxmedia'], 'Blumhouse': ['blumhouse'], 'Neon': ['neon'], 'Fremantle': ['fremantle'], 'Endeavor': ['endeavor', 'endeavorco'],
    'WME': ['wme'], 'CAA': ['caa'], 'United Talent Agency': ['unitedtalentagency', 'uta'], 'Fubo': ['fubotv', 'fubo'], 'Tubi': ['tubi', 'tubitv'],
    'Plex': ['plex'], 'Letterboxd': ['letterboxd'], 'Pluto TV': ['plutotv'], 'Vimeo': ['vimeo'], 'Patreon': ['patreon'], 'Substack': ['substack'],
    'Cameo': ['cameo'], 'Dapper Labs': ['dapperlabs'], 'Funko': ['funko'], 'Mattel': ['mattel'], 'Imax': ['imax'], 'Cinemark': ['cinemark'],
    'Fanatics': ['fanatics'], 'StubHub': ['stubhub'], 'SeatGeek': ['seatgeek'], 'Eventbrite': ['eventbrite'], 'Live Nation': ['livenation'],
    'Audible': ['audible'], 'SiriusXM': ['siriusxm'], 'iHeartMedia': ['iheartmedia'], 'Genius': ['genius'], 'SoundCloud': ['soundcloud'],
    'Epidemic Sound': ['epidemicsound'], 'Splice': ['splice'], 'Kobalt': ['kobalt', 'kobaltmusic'], 'Bandsintown': ['bandsintown'],
    'Pinewood Studios': ['pinewood'], 'Industrial Light & Magic': ['ilm', 'industriallightmagic'], 'Wētā FX': ['wetafx'], 'Framestore': ['framestore'],
    'DNEG': ['dneg'], 'Pixomondo': ['pixomondo'], 'Moonbug Entertainment': ['moonbug', 'moonbugentertainment'], 'Mythical Entertainment': ['mythicalentertainment'],
    'Dude Perfect': ['dudeperfect'], 'Jellysmack': ['jellysmack'], 'Spotter': ['spotter'], 'Night Media': ['night'], 'Overtime': ['overtime', 'overtimesports'],
};

const probes = [
    { ats: 'greenhouse', url: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`, count: (j) => j?.jobs?.length },
    { ats: 'lever', url: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`, count: (j) => (Array.isArray(j) ? j.length : undefined) },
    { ats: 'ashby', url: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`, count: (j) => j?.jobs?.length },
    { ats: 'smartrecruiters', url: (s) => `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=1`, count: (j) => (j?.totalFound > 0 ? j.totalFound : undefined) },
    { ats: 'workable', url: (s) => `https://apply.workable.com/api/v1/widget/accounts/${s}`, count: (j) => j?.jobs?.length },
];

async function tryOne(probe, slug) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 12000);
    try {
        const res = await fetch(probe.url(slug), { signal: controller.signal, headers: { 'User-Agent': 'hit-margin-jobs/0.1 (job board indexer)' } });
        if (!res.ok) return null;
        const json = await res.json();
        const n = probe.count(json);
        return n > 0 ? { ats: probe.ats, slug, jobs: n, sample: sampleTitle(probe.ats, json) } : null;
    } catch {
        return null;
    } finally {
        clearTimeout(t);
    }
}

function sampleTitle(ats, j) {
    if (ats === 'greenhouse') return j.jobs[0]?.title;
    if (ats === 'lever') return j[0]?.text;
    if (ats === 'ashby') return j.jobs[0]?.title;
    if (ats === 'smartrecruiters') return j.content?.[0]?.name;
    if (ats === 'workable') return j.jobs[0]?.title;
    return null;
}

const tasks = Object.entries(candidates).flatMap(([name, slugs]) => slugs.flatMap((slug) => probes.map((p) => ({ name, slug, p }))));
const found = {};
let i = 0;
async function worker() {
    while (i < tasks.length) {
        const { name, slug, p } = tasks[i++];
        const hit = await tryOne(p, slug);
        if (hit) (found[name] ??= []).push(hit);
    }
}
await Promise.all(Array.from({ length: 16 }, worker));
console.log(JSON.stringify(found, null, 2));
console.error(`probed ${tasks.length} endpoints, ${Object.keys(found).length}/${Object.keys(candidates).length} companies matched`);
