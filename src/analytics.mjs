// Google Analytics 4 + Search Console verification for every page built by layout().
// Empty cfg.ga4MeasurementId = no tracking code at all (local previews stay clean).
//
// Consent: analytics storage is denied by default for visitors in the EEA, UK and Switzerland
// (GA then sends cookieless pings only). Visitors whose browser time zone is in Europe see a
// small Accept / Decline bar; the choice is kept in localStorage. Ads storage is always denied:
// the site runs no ads.
//
// Events (tracking plan, see .agents/product-marketing.md for which decisions they feed):
//   sign_up            newsletter form submitted              method, page_section
//   begin_checkout     click to the Stripe featured-job link   value, currency, items, page_section
//   job_apply_click    "Apply on X's site" on a job page       company, category, featured
//   youtube_click      any link to the channel                 page_section
//   affiliate_click    rel="sponsored" link                    link_url, page_section
//   learn_click        link in a "Where to learn X" list       tool, link_domain, rank
// Key events to mark in GA4 admin: sign_up, begin_checkout. Page views of /welcome.html =
// confirmed subscribers.

// Microsoft Clarity (heatmaps, scroll depth, session recordings). Same consent rule as GA:
// browsers in a Europe/* time zone are denied until they accept; everyone else is granted.
// Clarity masks typed input (emails) by default; keep the project's masking on "Balanced" or "Strict".
function clarity(cfg) {
    const id = String(cfg.clarityProjectId ?? '').trim();
    if (!/^[a-z0-9]+$/.test(id)) return '';
    return `if(!hmOff)(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script","${id}");
var cv=asked||(/^Europe\\//.test(tz)?'denied':'granted');if(!hmOff)clarity('consentv2',{ad_Storage:'denied',analytics_Storage:cv});`;
}

const EEA = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];

export function analyticsHead(cfg) {
    const verify = cfg.googleSiteVerification ? `<meta name="google-site-verification" content="${String(cfg.googleSiteVerification).replace(/"/g, '')}">` : '';
    const id = String(cfg.ga4MeasurementId ?? '').trim();
    if (!/^G-[A-Z0-9]+$/.test(id)) return verify;
    const price = Number(cfg.featuredJobPriceUsd) || 0;
    return `${verify}
<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>
<script>
var hmOff=false,hmSet=null;try{var hq=location.search.match(/[?&]notrack=([01])\\b/);if(hq){hmSet=hq[1];localStorage.setItem('hm_notrack',hq[1])}hmOff=localStorage.getItem('hm_notrack')==='1'}catch(e){}
window['ga-disable-${id}']=hmOff;
if(hmSet)document.addEventListener('DOMContentLoaded',function(){var n=document.createElement('div');n.className='consent k';n.textContent=hmSet==='1'?'This browser is now excluded from Hit Margin analytics.':'Analytics re-enabled for this browser.';document.body.appendChild(n);setTimeout(function(){n.remove()},5000)});
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});
gtag('consent','default',{analytics_storage:'denied',region:${JSON.stringify(EEA)}});
try{var hmC=localStorage.getItem('hm_consent');if(hmC)gtag('consent','update',{analytics_storage:hmC})}catch(e){}
gtag('js',new Date());gtag('config','${id}');
(function(){
var sec=function(){return location.pathname.split('/')[1].replace(/\\.html$/,'')||'home'};
document.addEventListener('click',function(e){
var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.href;
if(h.indexOf('buy.stripe.com')>-1){gtag('event','begin_checkout',{currency:'USD',value:${price},items:[{item_id:'featured_job',item_name:'Featured job, 30 days',price:${price}}],page_section:sec()});return}
if(/youtube\\.com\\/@|youtube\\.com\\/channel/.test(h)){gtag('event','youtube_click',{page_section:sec()});return}
if(a.dataset.apply){gtag('event','job_apply_click',{company:a.dataset.company||'',category:a.dataset.category||'',featured:a.dataset.featured||'no'});return}
if(/(^|\\s)sponsored(\\s|$)/.test(a.rel)){gtag('event','affiliate_click',{link_url:h,page_section:sec()});return}
var l=a.closest('ol,ul'),p=l&&l.previousElementSibling;while(p&&!/^H[23]$/.test(p.tagName))p=p.previousElementSibling;
if(p&&/^Where to learn /.test(p.textContent)){var li=a.closest('li');gtag('event','learn_click',{tool:p.textContent.replace(/^Where to learn /,''),link_domain:a.hostname,rank:li?[].indexOf.call(l.children,li)+1:0})}
},true);
document.addEventListener('submit',function(e){if(e.target.classList&&e.target.classList.contains('sub'))gtag('event','sign_up',{method:'newsletter',page_section:sec(),form_location:e.target.getAttribute('data-loc')||'page'})},true);
var tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
var asked=null;try{asked=localStorage.getItem('hm_consent')}catch(e){}
if(/^Europe\\//.test(tz)&&!asked)document.addEventListener('DOMContentLoaded',function(){
var b=document.createElement('div');b.className='consent k';b.setAttribute('role','region');b.setAttribute('aria-label','Cookie consent');
b.innerHTML='<span>We use analytics cookies (Google Analytics, Microsoft Clarity) to see how the site is used. No ads, no selling data. <a href="/about.html#privacy">Details</a></span><button type="button" data-v="granted">Accept</button><button type="button" data-v="denied">Decline</button>';
b.addEventListener('click',function(e){var v=e.target.getAttribute&&e.target.getAttribute('data-v');if(!v)return;try{localStorage.setItem('hm_consent',v)}catch(x){}gtag('consent','update',{analytics_storage:v});if(window.clarity)clarity('consentv2',{ad_Storage:'denied',analytics_Storage:v});b.remove()});
document.body.appendChild(b)});
${clarity(cfg)}
})();
</script>
<style>.consent{position:fixed;left:12px;right:12px;bottom:12px;z-index:50;display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:var(--ink,#111);color:#fff;padding:12px 14px;font-size:12px;max-width:640px;margin:0 auto}.consent a{color:#FFD400}.consent span{flex:1 1 260px}.consent button{font:inherit;border:0;padding:8px 14px;cursor:pointer;background:#FFD400;color:#111}.consent button[data-v=denied]{background:transparent;color:#fff;border:1px solid #fff}</style>`;
}
