// Real SocialDads — weekly 5/6/7/8-a-side organiser.
// Plain ES modules, no build step. Data + GitHub login via Supabase.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY, APP_NAME, ENABLE_GITHUB } from './config.js';
import { drawTeams, validateRules, drawBalanced, playerStrengths } from './draw.js?v=r27-20261217b'; // same version as index.html, so a phone never mixes old and new files

// Team names and colours are just for fun: they are stored on each game and never used for stats
// (stats only know team 'A' / team 'B'). No name or colour chosen = the original Blue v Orange.
const PALETTE = {
  red: { label: 'Red', emoji: '🔴' }, orange: { label: 'Orange', emoji: '🟠' }, yellow: { label: 'Yellow', emoji: '🟡' },
  green: { label: 'Green', emoji: '🟢' }, blue: { label: 'Blue', emoji: '🔵' }, purple: { label: 'Purple', emoji: '🟣' },
  black: { label: 'Black', emoji: '⚫' }, white: { label: 'White', emoji: '⚪' },
};
const pal = (k) => PALETTE[k] || PALETTE.blue;
const freshStyle = () => ({ A: { name: '', colour: 'blue', badge: null, team: null }, B: { name: '', colour: 'orange', badge: null, team: null }, auto: true });
const matchStyle = (m) => {
  const side = (name, colour, badge, dflt) => {
    const s = { name: name || '', colour: PALETTE[colour] ? colour : dflt, badge: cleanBadge(badge), team: null };
    const x = savedTeams().find((t) => t.name.toLowerCase() === s.name.trim().toLowerCase() && t.colour === s.colour);
    if (x) s.team = x.id; // a game saved with a saved team shows it picked when you edit it
    return s;
  };
  return { A: side(m.team_a_name, m.team_a_colour, m.team_a_badge, 'blue'), B: side(m.team_b_name, m.team_b_colour, m.team_b_badge, 'orange') };
};
const tName = (st, t) => (st[t].name || '').trim() || pal(st[t].colour).label;

/* ------------------------------------------------- badges: each saved team's (Release 2.4, from TeamSorted 1.1) */
// A badge is either drawn by the app ({ s: shape, c: colour, c2, p: pattern, t: letters, e: emoji }) or a crest image
// that ships with the site ({ img: 'boca' }). Each game keeps its own copy, so old games never change.
const IMG_BADGES = { boca: { label: 'Boca crest', src: 'badges/boca.png' }, river: { label: 'River crest', src: 'badges/river.png' } };
const BADGE_SHAPES = { // drawn in a 100 x 100 box
  shield: ['Shield', 'M10 8h80v44c0 24-18 36-40 44C28 88 10 76 10 52z'],
  circle: ['Circle', 'M50 5a45 45 0 1 0 0 90a45 45 0 1 0 0-90z'],
  square: ['Square', 'M16 7h68a9 9 0 0 1 9 9v68a9 9 0 0 1-9 9H16a9 9 0 0 1-9-9V16a9 9 0 0 1 9-9z'],
  diamond: ['Diamond', 'M50 4 96 50 50 96 4 50z'],
  hex: ['Hexagon', 'M50 4 90 27v46L50 96 10 73V27z'],
  pennant: ['Pennant', 'M13 6h74v56L50 95 13 62z'],
};
const BADGE_PATTERNS = { plain: 'Plain', stripe: 'Stripe', halves: 'Halves', hoop: 'Hoop', sash: 'Sash' };
const PATTERN_PATH = { stripe: 'M38 0h24v100H38z', halves: 'M50 0h50v100H50z', hoop: 'M0 39h100v24H0z', sash: 'M-5 72 72 -5h26L-5 98z' };
const BADGE_EMOJI = ['⚽', '🦁', '🦅', '🐺', '🦊', '🐻', '🐝', '🦈', '🐓', '🔥', '⚡', '⭐', '👑', '🚀', '💀', '🌹', '🍺', '🧤'];
const BADGE_COLOURS = Object.keys(PALETTE);
const otherColour = (c) => (c === 'white' ? 'black' : 'white');
function cleanBadge(b) { // anything that isn't a well-formed badge counts as no badge
  if (!b || typeof b !== 'object') return null;
  if (b.img) return IMG_BADGES[b.img] ? { img: b.img } : null;
  if (!BADGE_SHAPES[b.s] || !PALETTE[b.c]) return null;
  return { s: b.s, c: b.c, c2: PALETTE[b.c2] && b.c2 !== b.c ? b.c2 : null, p: BADGE_PATTERNS[b.p] ? b.p : 'plain', t: String(b.t || '').slice(0, 3).toUpperCase(), e: b.e ? String(b.e).slice(0, 8) : '' };
}
const defaultBadge = (name, colour) => ({ s: 'shield', c: colour, c2: null, p: 'plain', t: initials(name || '').replace('?', '').slice(0, 3), e: '' });
const badgeMark = (b) => { const txt = b.e || b.t; return { txt, y: b.s === 'shield' || b.s === 'pennant' ? 46 : 51, size: b.e ? 46 : txt.length <= 1 ? 54 : txt.length === 2 ? 44 : 33 }; };
let badgeSeq = 0;
function badgeSVG(badge, size = 44, cls = '') {
  const b = cleanBadge(badge); if (!b) return '';
  if (b.img) return `<img class="bdg bdg-img ${cls}" src="${IMG_BADGES[b.img].src}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  const [bg, on] = IMG_COLOURS[b.c], d = BADGE_SHAPES[b.s][1], id = `bdg${++badgeSeq}`, m = badgeMark(b);
  return `<svg class="bdg ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${d}" fill="${bg}"/>${
    b.c2 && b.p !== 'plain' ? `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${PATTERN_PATH[b.p]}" fill="${IMG_COLOURS[b.c2][0]}" clip-path="url(#${id})"/>` : ''
    }<path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="1.5" stroke-linejoin="round"/>${
    m.txt ? `<text x="50" y="${m.y}" text-anchor="middle" dominant-baseline="central" font-family="'Barlow Condensed','Arial Narrow',system-ui,sans-serif" font-weight="800" font-size="${m.size}"${b.e ? '' : ` fill="${on}" stroke="${bg}" stroke-width="7" paint-order="stroke" stroke-linejoin="round"`}>${esc(m.txt)}</text>` : ''}</svg>`;
}
// crest images for the shared picture: loaded once, then drawn straight onto the canvas
const BADGE_IMG = {};
const badgeImage = (badge) => { const b = cleanBadge(badge); if (!b?.img) return Promise.resolve(null); return (BADGE_IMG[b.img] ||= loadImg(IMG_BADGES[b.img].src).then((i) => { BADGE_IMG[b.img + ':ready'] = i; return i; })); };
function drawBadge(x, badge, cx, cy, size, flat = false) { // the same badge on a canvas (shared pictures); false if there's nothing to draw. flat: no shadow
  const b = cleanBadge(badge); if (!b) return false;
  if (b.img) {
    const i = BADGE_IMG[b.img + ':ready']; if (!i) return false;
    const k = Math.min(size / i.width, size / i.height), w = i.width * k, h = i.height * k;
    x.save(); if (!flat) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 8; x.shadowOffsetY = 3; } x.drawImage(i, cx - w / 2, cy - h / 2, w, h); x.restore();
    return true;
  }
  const [bg, on] = IMG_COLOURS[b.c], path = new Path2D(BADGE_SHAPES[b.s][1]), m = badgeMark(b);
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 100, size / 100);
  if (!flat) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 8; x.shadowOffsetY = 3; } x.fillStyle = bg; x.fill(path); x.shadowColor = 'transparent';
  if (b.c2 && b.p !== 'plain') { x.save(); x.clip(path); x.fillStyle = IMG_COLOURS[b.c2][0]; x.fill(new Path2D(PATTERN_PATH[b.p])); x.restore(); }
  x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = 5; x.stroke(path);
  if (m.txt) {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${m.size}px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif`;
    if (!b.e) { x.strokeStyle = bg; x.lineWidth = 7; x.strokeText(m.txt, 50, m.y + 3); }
    x.fillStyle = b.e ? '#000' : on; x.fillText(m.txt, 50, m.y + 3);
  }
  x.restore(); return true;
}
// saved teams (Admin → Teams), and a side's style when one is picked
const savedTeams = () => (state.teamsMissing ? [] : state.teams || []);
const teamStyle = (x) => ({ name: x.name, colour: x.colour, badge: cleanBadge(x.badge), team: x.id });
// New game starts with the first two saved teams (like Boca v River); with fewer than two it starts blank
function autoStyle() {
  const t = savedTeams();
  if (t.length < 2) return freshStyle();
  const a = t[0], b = t.slice(1).find((x) => x.colour !== a.colour);
  return b ? { A: teamStyle(a), B: teamStyle(b) } : freshStyle();
}
const $app = document.getElementById('app');
document.title = APP_NAME;

// Tidy whatever was pasted into config.js: stray quotes/spaces, and any path on the end of the
// URL (Supabase's dashboard shows ".../rest/v1/" in places, which breaks sign-in).
const stripQuotes = (v) => String(v ?? '').trim().replace(/^['"`\u2018\u2019\u201C\u201D]+|['"`\u2018\u2019\u201C\u201D]+$/g, '').trim();
function cleanUrl(v) {
  const s = stripQuotes(v);
  try { return new URL(s).origin; } catch { return s; }
}
const SB_URL = cleanUrl(SUPABASE_URL);
const SB_KEY = stripQuotes(SUPABASE_ANON_KEY);
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SB_URL) && !SB_KEY.includes('YOUR-ANON') && SB_KEY.length > 20;
const sb = configured
  ? createClient(SB_URL, SB_KEY, { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } })
  : null;

const state = {
  session: null, profile: null, enteredFor: null, ready: false,
  players: [], matches: [], mp: [], ballots: new Set(), motm: [], stats: [], profiles: [],
};
const ui = {
  draft: { date: today(), format: 6, selected: new Set(), teams: null, animate: false, rules: { together: [], apart: [] }, ruleType: 'together', rulePick: new Set() },
  sort: { key: 'wins', dir: -1 },
  screamer: {}, // (Release 2.2, no longer used)
  gaw: {}, // Game awards box: match id -> { award, pick } while an organiser is choosing
  months: new Map(), // Matches page: which months are open (YYYY-MM -> true/false), while the app is open
  mfold: new Map(),  // a game's page: which boxes are open ('match id:box' -> true/false), while the app is open
  year: new Date().getFullYear(),
  merge: null,
  style: { draft: freshStyle() },
  bdg: { team: null }, // Admin → Teams: the team being edited
  choice: {},
  fold: new Set(),   // which folding Admin sections are open
};
let routeToken = 0;
const linkError = /error_description=|error_code=/.test(location.hash);
// An invite link looks like  https://your-site/?invite=TOKEN . Remember it (it survives the email sign-in) and tidy the address bar.
try {
  const qs = new URLSearchParams(location.search);
  const tok = qs.get('invite');
  if (tok) {
    localStorage.setItem('rsd_invite', tok.replace(/[^a-zA-Z0-9]/g, ''));
    qs.delete('invite');
    history.replaceState(null, '', location.pathname + (qs.toString() ? `?${qs}` : '') + location.hash);
  }
} catch { /* storage blocked: the invite just won't be auto-applied */ }
// A sign-in link from the email looks like  https://your-site/?token_hash=…&type=email .
// Work and university email systems open links to check them, which would use up a one-time link,
// so the app never signs in when the page loads: it waits for a tap on "Finish signing in".
let pendingLink = null;
try {
  const qs = new URLSearchParams(location.search);
  const th = qs.get('token_hash');
  if (th) {
    const type = qs.get('type');
    pendingLink = { token_hash: th.replace(/[^a-zA-Z0-9_-]/g, ''), type: ['email', 'magiclink', 'signup', 'invite'].includes(type) ? type : 'email' };
    try { sessionStorage.setItem('rsd_link', JSON.stringify(pendingLink)); } catch { /* keep it in memory only */ }
    qs.delete('token_hash'); qs.delete('type');
    history.replaceState(null, '', location.pathname + (qs.toString() ? `?${qs}` : '') + location.hash);
  } else {
    pendingLink = JSON.parse(sessionStorage.getItem('rsd_link') || 'null'); // survives a refresh before the tap
  }
} catch { /* no link */ }
const clearPendingLink = () => { pendingLink = null; try { sessionStorage.removeItem('rsd_link'); } catch { /* ignore */ } };
const pendingInvite = () => { try { return localStorage.getItem('rsd_invite'); } catch { return null; } };
const clearInvite = () => { try { localStorage.removeItem('rsd_invite'); } catch { /* ignore */ } };

/* ------------------------------------------------- add to home screen (matched to the phone) */
// Works out the phone and browser from what the browser reports about itself.
// (window.__demoDevice is only set by the demo, to pretend to be another phone.)
function deviceInfo() {
  if (window.__demoDevice) return window.__demoDevice;
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPads report as a Mac
  const android = /Android/i.test(ua);
  const inApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|; wv\)/.test(ua);
  const browser = inApp ? 'inapp'
    : ios ? (/CriOS/.test(ua) ? 'chrome' : /FxiOS/.test(ua) ? 'firefox' : /EdgiOS/.test(ua) ? 'edge' : 'safari')
    : android ? (/SamsungBrowser/.test(ua) ? 'samsung' : /Firefox/.test(ua) ? 'firefox' : 'chrome') : 'other';
  let standalone = false;
  try { standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { /* old browser */ }
  return { os: ios ? 'ios' : android ? 'android' : 'computer', browser, standalone, ipad: ios && !/iPhone|iPod/.test(ua) };
}
// Chrome on Android can show its own "Install app" box: keep the offer until someone taps the button.
let installOffer = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installOffer = e; if (state.ready) route(true); });
window.addEventListener('appinstalled', () => { installOffer = null; setHomeHidden(); toast(`${APP_NAME} is on your home screen`); if (state.ready) route(true); });
const HOME_KEY = 'rsd_home_hidden';
const homeHidden = () => { try { return Date.now() < +(localStorage.getItem(HOME_KEY) || 0); } catch { return false; } };
const setHomeHidden = (days = 30) => { try { localStorage.setItem(HOME_KEY, String(Date.now() + days * 864e5)); } catch { /* ignore */ } };
const SHARE_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
// The note shown under the iPhone (Safari) steps. Change the wording here as you like:
// it always shows as a note under the list, never as a numbered step.
const IPHONE_NOTE = `older iphone or iOS - Tap the Share button ${SHARE_ICON} at the bottom of Safari instead of steps 1 and 2`;
const homeSteps = (os, browser) => {
  const name = esc(APP_NAME);
  if (browser === 'inapp') return [`You're looking at this inside another app. Open it in ${os === 'ios' ? 'Safari' : 'Chrome'} first: use that app's menu (often <b>•••</b> or the compass icon) and choose <b>Open in ${os === 'ios' ? 'Safari' : 'browser'}</b>`, 'Then come back to this page for the steps'];
  if (os === 'ios') {
    const share = browser === 'chrome' ? `Tap the <b>Share</b> button ${SHARE_ICON} in the address bar at the top`
      : browser === 'firefox' || browser === 'edge' ? `Tap the menu (<b>☰</b> or <b>•••</b>), then <b>Share</b> ${SHARE_ICON}`
      : null;
    if (!share) { // Safari: newer iPhones put Share behind the menu button next to the web address
      return ['Tap the menu button <b>☰</b> (three lines) next to the web address',
        `Tap <b>Share</b> ${SHARE_ICON}`,
        'Tap <b>Add to Home Screen</b>. If you can\'t see it, tap <b>View More</b> and find it in the list',
        'Tap <b>Add</b>',
        `Open ${name} from the new icon and sign in once more: type the 6-digit code from the email (the link opens Safari, not the icon)`];
    }
    return [share, 'Tap <b>Add to Home Screen</b>. If you can\'t see it, tap <b>View More</b> or scroll down', 'Tap <b>Add</b>',
      `Open ${name} from the new icon and sign in once more: type the 6-digit code from the email (the link opens Safari, not the icon)`];
  }
  if (os === 'android') {
    if (browser === 'samsung') return ['Tap the menu <b>☰</b> at the bottom right', 'Tap <b>Add page to</b>, then <b>Home screen</b>', 'Tap <b>Add</b>', `Open ${name} from the new icon: you'll still be signed in`];
    if (browser === 'firefox') return ['Tap the menu <b>⋮</b>', 'Tap <b>Install</b> (or <b>Add to Home screen</b>)', 'Tap <b>Add</b>', `Open ${name} from the new icon`];
    return ['Tap the menu <b>⋮</b> at the top right of Chrome', 'Tap <b>Install app</b> or <b>Add to home screen</b>', 'Tap <b>Install</b>', `Open ${name} from the new icon: you'll still be signed in`];
  }
  return [];
};
const stepsList = (os, browser) => {
  const steps = homeSteps(os, browser);
  const note = os === 'ios' && browser === 'safari' ? IPHONE_NOTE : '';
  return `<ol class="home-steps">${steps.map((t) => `<li>${t}</li>`).join('')}</ol>${note ? `<p class="muted small-text home-note">${note}</p>` : ''}`;
};
function homeCard() { // Matches page: phones only, not already on the home screen, not dismissed
  const d = deviceInfo();
  if (d.os === 'computer' || d.standalone || homeHidden()) return '';
  const where = d.os === 'ios' ? (d.ipad ? 'iPad' : 'iPhone') : 'phone';
  return `<section class="card home-card"><h2>Add ${esc(APP_NAME)} to your ${where}</h2>
    <p class="muted small-text">It opens like an app, full screen, straight from your home screen.</p>
    ${d.os === 'android' && installOffer
      ? `<button class="btn block" data-act="install-app">Install app</button>`
      : stepsList(d.os, d.browser)}
    <div class="btn-row" style="margin-top:10px"><button class="btn ghost small" data-act="home-later">Not now</button></div></section>`;
}
function homeHowTo() { // Profile page: always available, with the other phone's steps for helping friends
  const d = deviceInfo();
  if (d.standalone) return `<section class="card"><h2>Home screen</h2><p class="muted" style="margin:0">You're using ${esc(APP_NAME)} from your home screen. ✓</p></section>`;
  const tab = ui.homeTab || (d.os === 'computer' ? 'ios' : d.os);
  const mine = tab === d.os;
  const site = location.origin + location.pathname;
  return `<section class="card"><h2>Add to your home screen</h2>
    ${d.os === 'computer' ? `<p class="muted small-text">Open this link on your phone, then follow the steps for your phone:</p>
      <div class="inline-add" style="margin:0 0 12px"><input type="text" readonly id="site-url" value="${esc(site)}" aria-label="Site link" onfocus="this.select()"><button class="btn ghost" data-act="copy-site">Copy</button></div>` : ''}
    <div class="seg two" role="group" aria-label="Phone" style="margin-bottom:12px">
      <button class="${tab === 'ios' ? 'on' : ''}" data-act="home-tab" data-v="ios" aria-pressed="${tab === 'ios'}">iPhone<small>${d.os === 'ios' ? 'your phone' : 'and iPad'}</small></button>
      <button class="${tab === 'android' ? 'on' : ''}" data-act="home-tab" data-v="android" aria-pressed="${tab === 'android'}">Android<small>${d.os === 'android' ? 'your phone' : 'Samsung, Pixel…'}</small></button></div>
    ${mine && d.os === 'android' && installOffer ? '<button class="btn block" data-act="install-app">Install app</button>' : stepsList(tab, mine ? d.browser : tab === 'ios' ? 'safari' : 'chrome')}
    ${mine ? '' : `<p class="muted small-text" style="margin:10px 0 0">Steps for ${tab === 'ios' ? 'Safari on an iPhone' : 'Chrome on Android'}</p>`}
  </section>`;
}

/* ------------------------------------------------- notifications (Release 2.7, the same as TeamSorted's) */
// Short messages to people's phones: teams are out, full time (add your goals and vote), and the man of the match
// and game awards once voting closes. An admin makes the keys and sets them live (Admin → Notifications); each person
// turns them on for their own phone (Profile → Notifications, or the card on Matches). The sending is done by the
// Supabase Edge Function "push", which asks the database who should get what (push_claim / push_targets).
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (t) => Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// This phone's notifications. (The preview swaps in a pretend version: window.__demoPush.)
const PUSH = window.__demoPush || {
  supported: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  permission: () => (window.Notification ? Notification.permission : 'denied'),
  async current() { if (!this.supported()) return null; const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; },
  async on(key) {
    const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    if ((await Notification.requestPermission()) !== 'granted') throw new Error(`Notifications weren't allowed. You can allow them for ${APP_NAME} in your phone's settings.`);
    const old = await reg.pushManager.getSubscription();
    if (old && b64u(old.options?.applicationServerKey || []) !== key) await old.unsubscribe(); // made with keys that have since been replaced
    return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(key) });
  },
  async off() { const sub = await this.current(); if (sub) await sub.unsubscribe(); return sub; },
};
// tapping a notification while the app is open: go to that game
try { navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.open != null) location.hash = String(e.data.open).replace(/^#?/, '#'); }); } catch { /* no service worker here */ }
const pushKey = () => state.settings?.push_public_key || '';
const notifyLive = () => !state.pushMissing && !!pushKey() && state.settings?.notify_live === 'on';
const notifyKindOn = (k) => (state.settings?.['notify_' + k] || 'on') === 'on';
async function savePushSub(sub) {
  const j = sub?.toJSON?.() || {}, d = deviceInfo();
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return;
  const { error } = await sb.rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_device: d.os === 'ios' ? (d.ipad ? 'iPad' : 'iPhone') : d.os === 'android' ? 'Android' : 'Computer' });
  if (error) console.error(error);
}
// on | off | blocked (in the phone's settings) | needs-home (iPhone, not opened from the Home Screen) | unsupported | not-set-up (no keys yet)
function pushStatus() {
  if (state.pushMissing || !pushKey()) return 'not-set-up';
  if (!PUSH.supported()) { const d = deviceInfo(); return d.os === 'ios' && !d.standalone ? 'needs-home' : 'unsupported'; }
  if (PUSH.permission() === 'denied') return 'blocked';
  return state.pushSub ? 'on' : 'off';
}
// Tell the push function something has happened. The database decides who (if anyone) hears about it, and only ever once.
function pushNotify(kind, ref) {
  if (!notifyLive() || !notifyKindOn(kind)) return;
  try { sb.functions.invoke('push', { body: { kind, ref } }).catch(() => {}); } catch { /* notifications are a nice-to-have: never block the app */ }
}
const NOTIFY_KINDS = [
  ['teams_out', 'Line-up', 'When the teams are saved, to everyone playing, with the team they\'re in (and a reminder for whoever has the bibs).'],
  ['full_time', 'Full time', 'When the final score goes in, to everyone who played: add your goals and vote for man of the match.'],
  ['motm_result', 'Man of the match and game awards', 'When voting closes, to everyone: the man of the match and any game awards (Screamer, Bicycle kick, Header) given by then.'],
];
const PUSH_LATER = 'rsd_push_later';
const pushLater = () => { try { return +localStorage.getItem(PUSH_LATER) > Date.now(); } catch { return false; } };
function pushCard() { // Matches: one small card, only when notifications are live and this phone could have them
  if (!notifyLive() || pushLater()) return '';
  const st = pushStatus();
  if (st !== 'off' && st !== 'needs-home') return '';
  return `<section class="card push-card"><div><b>🔔 Get told when the teams are out</b>
      <p class="muted small-text">${st === 'off' ? 'And when it\'s time to add your goals and vote, and who got man of the match. On this phone only.' : `On iPhone, add ${esc(APP_NAME)} to your home screen first, then turn notifications on from the icon.`}</p></div>
    <div class="btn-row" style="margin:8px 0 0">${st === 'off' ? '<button class="btn small" data-act="push-on">Turn on</button>' : '<a class="btn small" href="#/me">How to add it</a>'}<button class="btn ghost small" data-act="push-later">Not now</button></div></section>`;
}
function pushProfileCard() {
  if (state.pushMissing || (!notifyLive() && !isAdmin())) return '';
  const st = pushStatus();
  if (st === 'not-set-up') return '';
  const live = NOTIFY_KINDS.filter(([k]) => notifyKindOn(k)).map(([, n]) => n.toLowerCase());
  const body = {
    on: `<p class="small-text"><b>On for this phone.</b></p><div class="btn-row" style="margin:0"><button class="btn ghost small" data-act="push-test">Send me a test</button><button class="btn ghost small" data-act="push-off">Turn off on this phone</button></div>`,
    off: '<button class="btn block" data-act="push-on">Turn on notifications</button><p class="muted small-text" style="margin:8px 0 0">Your phone will ask you to allow them. It\'s for this phone only: turn them on again on any other phone or computer you use.</p>',
    blocked: `<p class="small-text warn-note" style="margin:0">Notifications are blocked for ${esc(APP_NAME)} in this phone's settings. Allow them there, then come back here.</p>`,
    'needs-home': `<p class="small-text" style="margin:0">On iPhone and iPad, notifications only work once ${esc(APP_NAME)} is on your home screen. Add it (the steps are further down this page), open it from the icon, then come back here.</p>`,
    unsupported: '<p class="small-text muted" style="margin:0">This browser can\'t show notifications. Try Chrome on Android, or the home-screen app on iPhone.</p>',
  }[st];
  return `<section class="card" id="push-me"><div class="rowhead"><h2>Notifications</h2><span class="count${st === 'on' ? ' ok' : ''}">${st === 'on' ? 'On' : 'Off'}</span></div>
    <p class="muted small-text">${notifyLive() ? (live.length ? `${esc(APP_NAME)} sends: ${esc(live.join(', '))}.` : 'No notifications are switched on at the moment.') : 'Not live yet: only you (an admin) see this. Set them live in Admin → Notifications.'}</p>${body}</section>`;
}
function notifyFold() { // Admin → Notifications: the keys (once), live on/off, and which ones go out
  if (state.pushMissing) return fold('notify', 'Notifications', 'Needs a database update', '<p class="small-text warn-note" style="margin:0">Notifications need a quick database update: run <b>supabase/migration_release_2_7.sql</b> in the Supabase SQL editor.</p>');
  const key = pushKey(), k = ui.pushKeys, st = pushStatus();
  if (k || !key) {
    return fold('notify', 'Notifications', k ? 'Keys made' : 'Not set up yet', `<p class="muted small-text">Short messages to people's phones when the teams are out, at full time, and when the man of the match is in. Setting up is a one-off: make the keys here, then add them and the <b>push</b> function in Supabase (RELEASE-2.7.md has the steps).</p>
      ${k ? `<p class="small-text"><b>Keys made.</b> Put these two into Supabase → Edge Functions → Secrets, then add the <b>push</b> function. The private key is shown this once: it isn't kept anywhere else.</p>
        <label class="field"><span>VAPID_PUBLIC_KEY</span><textarea class="nudge-text" readonly rows="2" onfocus="this.select()">${esc(k.pub)}</textarea></label>
        <label class="field"><span>VAPID_PRIVATE_KEY (keep it secret)</span><textarea class="nudge-text" readonly rows="2" onfocus="this.select()">${esc(k.priv)}</textarea></label>
        <div class="btn-row" style="margin:0"><button class="btn small" data-act="push-keys-copy">Copy both</button><button class="btn ghost small" data-act="push-keys-done">I've saved them</button></div>`
      : '<button class="btn" data-act="push-keys-make">Make the notification keys</button>'}`, !!k);
  }
  const live = notifyLive();
  const on = Object.keys(state.pushPeople || {}).filter((id) => state.profiles.some((p) => p.id === id && p.is_approved)).length;
  const members = state.profiles.filter((p) => p.is_approved).length;
  return fold('notify', 'Notifications', live ? 'Live' : 'Off', `<p class="muted small-text">Short messages to people's phones. Each person turns them on for themselves, on each phone (Profile → Notifications). On iPhone that needs ${esc(APP_NAME)} on the home screen.</p>
    <ul class="plist"><li class="wrap feature-row"><div class="who">Notifications <span class="badge ${live ? 'win' : ''}">${live ? 'Live' : 'Off'}</span><small>${live ? 'Everyone is offered them, and the ones switched on below go out.' : 'Nothing is sent and nobody is asked, until you set them live.'}</small></div>
      <div class="acts"><button class="btn ${live ? 'ghost' : ''} small" data-act="notify-set" data-k="notify_live" data-v="${live ? 'off' : 'on'}">${live ? 'Switch off' : 'Set live'}</button></div></li>
    ${NOTIFY_KINDS.map(([kk, name, who]) => `<li class="wrap feature-row"><div class="who">${name} <span class="badge ${notifyKindOn(kk) ? 'win' : ''}">${notifyKindOn(kk) ? 'On' : 'Off'}</span><small>${esc(who)}</small></div>
      <div class="acts"><button class="btn ghost small" data-act="notify-set" data-k="notify_${kk}" data-v="${notifyKindOn(kk) ? 'off' : 'on'}">${notifyKindOn(kk) ? 'Switch off' : 'Switch on'}</button></div></li>`).join('')}</ul>
    <p class="muted small-text"><b>${on} of ${members}</b> members have them on (Admin → Members shows who). Each one is sent once: changing a score later doesn't send it again, and whoever saves the teams or the score isn't sent one for it.</p>
    <div class="btn-row" style="margin:0">${st === 'on' ? '<button class="btn ghost small" data-act="push-test">Send me a test</button>' : '<a class="btn ghost small" href="#/me">Turn them on for your phone</a>'}<button class="btn ghost small" data-act="push-keys-make">Make new keys</button></div>`);
}
function pushTag(p) { // Admin → Members: who has notifications on
  if (state.pushMissing || !pushKey() || !state.pushPeople) return '';
  const d = state.pushPeople[p.id];
  return d ? `<small class="seen">🔔 Notifications on · ${esc([...new Set(d)].join(', '))}</small>` : '';
}

// When the app is opened from the home-screen icon, note the phone type and the date so admins can see
// who has it set up (Admin → Members). Each person can only ever mark themselves, and only admins can read it.
const HOME_MARK_KEY = 'rsd_home_marked';
async function markHomeScreen() {
  const d = deviceInfo(), uid = state.session?.user?.id;
  if (!d.standalone || !uid) return;
  const key = `${HOME_MARK_KEY}:${uid}`, day = today();
  try { if (localStorage.getItem(key) === day) return; } catch { /* storage blocked: mark anyway */ }
  const device = d.os === 'ios' ? (d.ipad ? 'ipad' : 'iphone') : d.os === 'android' ? 'android' : 'other';
  const { error } = await sb.rpc('mark_home_screen', { p_device: device }); // before the SQL is run this just fails quietly
  if (!error) try { localStorage.setItem(key, day); } catch { /* ignore */ }
}
// phones keep home-screen apps open in the background, so check again when it comes back to the front
// When anyone opens the app (browser or home-screen icon), note the time so admins can see who's been on
// (Admin → Members, and "Still to do" on a finished game). At most every 15 minutes per phone; each person only ever marks themselves.
const SEEN_KEY = 'rsd_seen';
async function markSeen() {
  const d = deviceInfo(), uid = state.session?.user?.id;
  if (!uid) return;
  const key = `${SEEN_KEY}:${uid}`;
  try { if (Date.now() - +(localStorage.getItem(key) || 0) < 15 * 60000) return; } catch { /* storage blocked: mark anyway */ }
  const device = d.os === 'ios' ? (d.ipad ? 'ipad' : 'iphone') : d.os === 'android' ? 'android' : d.os === 'computer' ? 'computer' : 'other';
  const { error } = await sb.rpc('mark_seen', { p_via: d.standalone ? 'home_screen' : 'browser', p_device: device }); // before the SQL is run this just fails quietly
  if (!error) try { localStorage.setItem(key, String(Date.now())); } catch { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.ready) { markHomeScreen().catch(() => {}); markSeen().catch(() => {}); } });
const DEVICE_NAME = { iphone: 'iPhone', ipad: 'iPad', android: 'Android', other: 'Phone' };
const localDay = (t) => new Date(new Date(t).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function homeTag(p) { // one line under each member's name in Admin → Members
  const h = state.home?.[p.id];
  if (!h) return '<small class="hs">Not opened from the home screen yet</small>';
  const n = Math.round((dateObj(today()) - dateObj(localDay(h.last_at))) / 864e5);
  const when = n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 30 ? `${n} days ago` : `on ${dateObj(localDay(h.last_at)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  return `<small class="hs yes${n >= 30 ? ' stale' : ''}"><span class="hs-dot" aria-hidden="true"></span>Home screen · ${DEVICE_NAME[h.device] || 'Phone'} · last opened ${when}</small>`;
}

// "today 18:40", "yesterday 21:05", "Monday 19:30", "12 days ago"
function seenText(t) {
  const d = new Date(t);
  const n = Math.round((dateObj(today()) - dateObj(localDay(t))) / 864e5);
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return n <= 0 ? `today ${hm}` : n === 1 ? `yesterday ${hm}` : n < 7 ? `${d.toLocaleDateString('en-GB', { weekday: 'long' })} ${hm}` : n < 30 ? `${n} days ago` : `on ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
function seenTag(p) { // Admin → Members: when they were last on the app
  const h = state.seen?.[p.id];
  return `<small class="seen">${h ? `Last on ${seenText(h.last_at)} · ${h.via === 'home_screen' ? 'home-screen app' : 'browser'}` : 'No visit recorded yet'}</small>`;
}

/* ------------------------------------------------------------------ helpers */
function today() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateObj = (d) => new Date(d + 'T12:00:00');
const fmtLong = (d) => dateObj(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const isAdmin = () => !!(state.profile?.is_admin && state.profile?.is_approved);
const isOrganiser = () => !!(state.profile?.is_approved && (state.profile?.is_admin || state.profile?.can_organise));
// Admins manage every game; organisers only the games they drew (created).
const canManage = (m) => !!m && (isAdmin() || (isOrganiser() && m.created_by === state.session?.user?.id));
const pname = (id) => player(id)?.name || 'a player';
const player = (id) => state.players.find((p) => p.id === id);
const myPlayer = () => state.players.find((p) => p.profile_id === state.session?.user?.id);
const initials = (n) => String(n || '?').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '?';

function disc(p) {
  const name = p?.name || p?.display_name || p?.github_username || '?';
  const img = p?.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc(initials(name));
  return `<span class="disc">${img}</span>`;
}

let toastTimer;
function toast(msg, isErr = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isErr ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ''), isErr ? 5000 : 2400);
}
const errMsg = (e) => e?.message || String(e);

async function busy(el, fn) {
  if (el) el.disabled = true;
  try { await fn(); } catch (e) { console.error(e); toast(errMsg(e), true); }
  finally { if (el && el.isConnected) el.disabled = false; }
}

/* --------------------------------------------------------------- data layer */
async function loadAll() {
  const q = [
    sb.from('players').select('*').order('name'),
    sb.from('matches').select('*').order('played_on', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('match_players').select('*'),
    sb.from('motm_ballots').select('match_id'),
    sb.from('motm_results').select('*'),
    sb.from('player_stats').select('*'),
    sb.from('profiles').select('*').order('created_at'),
  ];
  const res = await Promise.all(q);
  const bad = res.find((r) => r.error);
  if (bad) throw bad.error;
  const [pl, ma, mp, bal, mr, st, pr] = res.map((r) => r.data);
  Object.assign(state, {
    players: pl, matches: ma, mp, ballots: new Set(bal.map((b) => b.match_id)), motm: mr, stats: st, profiles: pr,
  });
  // Group settings + draw rules (migration_rules_visibility.sql). The database only returns the rules
  // this person is allowed to see; if the tables aren't there yet, the rules still come with each game.
  const [cfg, rules, hs] = await Promise.all([sb.from('app_settings').select('key, value'), sb.from('match_rules').select('match_id, rules'),
    isAdmin() ? sb.from('home_screen').select('user_id, device, first_at, last_at') : Promise.resolve({ data: [] })]);
  state.homeMissing = !!hs.error; // migration_home_screen.sql not run yet
  // Release 2 (migration_release_2.sql): feature switches and the award list. Before the SQL is run,
  // features stay admin-only previews and the standard awards are used.
  const [fx, aw, seen, gaw, gbib, gteam, gog] = await Promise.all([sb.from('app_features').select('key, enabled'), sb.from('awards').select('*').order('sort').order('created_at'),
    isAdmin() ? sb.from('last_seen').select('user_id, last_at, via, device') : Promise.resolve({ data: null }),
    sb.from('match_awards').select('match_id, award, player_id'),
    sb.from('match_bibs').select('match_id, player_id, by_organiser, set_at'),
    sb.from('saved_teams').select('id, name, colour, badge, sort').order('sort').order('created_at'),
    sb.from('match_own_goals').select('id, match_id, for_team, player_id, added_by')]);
  // Release 2.6 (migration_release_2_6.sql): own goals. Before the SQL is run, nothing shows.
  state.ogMissing = !!gog.error;
  state.ownGoals = gog.data || [];
  // Release 2.4 (migration_release_2_4.sql): saved teams with badges. Before the SQL is run, New game works as before.
  state.teamsMissing = !!gteam.error;
  state.teams = gteam.data || [];
  state.teams.forEach((t) => badgeImage(t.badge)); // crest images ready for the shared picture
  if (ui.style.draft.auto) ui.style.draft = autoStyle();
  // Release 2.3 (migration_release_2_3.sql): who has the bibs. Before the SQL is run, nothing shows.
  state.bibsMissing = !!gbib.error;
  state.bibs = gbib.data || [];
  // Release 2.2 (migration_release_2_2.sql): game awards (the Screamer). Before the SQL is run there are none.
  state.matchAwardsMissing = !!gaw.error;
  state.matchAwards = gaw.data || [];
  state.seenMissing = !!seen.error;
  state.seen = seen.data ? Object.fromEntries(seen.data.map((r) => [r.user_id, r])) : null; // admins only
  state.featuresMissing = !!fx.error;
  state.features = Object.fromEntries((fx.data || []).map((r) => [r.key, r.enabled]));
  state.awardsMissing = !!aw.error;
  state.awards = aw.error ? null : aw.data;
  state.home = Object.fromEntries((hs.data || []).map((r) => [r.user_id, r]));
  state.settingsMissing = !!cfg.error;
  state.settings = Object.fromEntries((cfg.data || []).map((r) => [r.key, r.value]));
  if (!ui.yearPicked) ui.year = curYear(); // open on the season being played now (Release 2.7: it can start before 1 January)
  state.rules = Object.fromEntries((rules.data || []).map((r) => [r.match_id, r.rules]));
  // Release 2.7 (migration_release_2_7.sql): notifications. Before the SQL is run, none of it shows.
  const [ps, psub, pp] = await Promise.all([sb.from('push_subscriptions').select('endpoint'), PUSH.current().catch(() => null),
    isAdmin() ? sb.rpc('push_people') : Promise.resolve({ data: null })]);
  state.pushMissing = !!ps.error;
  const subKey = psub?.options?.applicationServerKey ? b64u(psub.options.applicationServerKey) : null;
  state.pushSub = psub?.endpoint && (!subKey || subKey === pushKey()) ? psub.endpoint : null; // made with keys that have since been replaced: off until turned on again
  if (state.pushSub && !ps.error && pushKey() && !(ps.data || []).some((r) => r.endpoint === state.pushSub)) savePushSub(psub); // this phone is on, but not on this account (yet)
  state.pushPeople = pp.error || !pp.data ? null : Object.fromEntries(pp.data.map((r) => [r.user_id, r.devices || []]));
}
/* ------------------------------------------------- feature switches (Admin → Features) */
const FEATURES = [
  ['player_cards', '🃏 Player cards', 'Tap a name in Stats, on a saved game\'s pitch or on the Awards page to see form, win rate, best teammate and nemesis.'],
  ['awards', '🏆 Awards page', 'Golden Boot, Star Man, Always the Bridesmaid and more, plus any awards you add. From the Stats page.'],
  ['season_picture', '📸 Season picture', 'A picture of the season\'s award winners to share in WhatsApp, from the Stats and Awards pages.'],
  ['balanced_teams', '⚖️ Balanced teams', 'Organisers choose Balanced or Random on New game. Balanced evens the teams out using past results (needs 4 games with a final score). While this is off, the draw is random, as before.'],
];
const featureLive = (k) => !!state.features?.[k];
// Admins can always see a feature (to try it out); everyone else only once it's live.
const canSee = (k) => featureLive(k) || isAdmin();
const previewNote = (k) => (featureLive(k) ? '' : `<p class="preview-note">Preview: only admins can see this. Switch it on in <a href="#/admin" data-act="open-fold" data-k="features">Admin → Features</a> when you're ready.</p>`);
async function refresh(keepScroll = true) {
  await loadAll();
  await route(keepScroll);
}

/* -------------------------------------------------------------------- boot */
async function boot() {
  if (!configured) { $app.innerHTML = setupScreen(); return; }
  sb.auth.onAuthStateChange((evt, session) => {
    state.session = session;
    if (evt === 'SIGNED_OUT') { state.enteredFor = null; state.ready = false; ui.loginEmail = null; showLogin(); return; }
    if (evt === 'INITIAL_SESSION' || evt === 'SIGNED_IN') setTimeout(() => enter(session), 0);
  });
}

async function enter(session) {
  const uid = session?.user?.id;
  if (!uid) return pendingLink ? showConfirmLink() : showLogin();
  if (pendingLink) clearPendingLink();
  if (state.enteredFor === uid) return;
  state.enteredFor = uid;
  $app.innerHTML = '<p class="boot">Loading…</p>';
  try {
    const inviteTok = pendingInvite();
    let welcome = null;
    if (inviteTok) {
      const { data: gName, error: invErr } = await sb.rpc('claim_invite', { p_token: inviteTok });
      clearInvite();
      if (invErr) setTimeout(() => toast(errMsg(invErr), true), 400);
      else welcome = gName;
    }
    const { data: profile, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error) throw error;
    if (!profile) return showNoProfile();
    if (welcome) setTimeout(() => toast(`Welcome, ${welcome}! Your games and stats are linked to you.`), 600);
    state.profile = profile;
    if (!profile.name_confirmed) return showNamePrompt();
    if (!profile.is_approved) return showPending();
    markHomeScreen().catch(() => {});
    markSeen().catch(() => {});
    await loadAll();
    state.ready = true;
    renderShell();
    await route();
  } catch (e) {
    console.error(e);
    state.enteredFor = null;
    $app.innerHTML = `<div class="hero"><div class="hero-in"><h1>Couldn't load</h1><p>${esc(errMsg(e))}</p>
      <p class="small-text">If this mentions a missing table or view, run supabase/schema.sql in the Supabase SQL editor.</p>
      <button class="btn block" data-act="reload">Try again</button>
      <p style="margin-top:12px"><button class="btn ghost block" data-act="signout-now">Sign out</button></p></div></div>`;
  }
}

/* ---------------------------------------------------------------- screens */
function setupScreen() {
  return `<div class="hero"><div class="hero-in"><h1>Almost there</h1>
    <p>Open <b>config.js</b> and add your Supabase Project URL (like <b>https://abcd.supabase.co</b>) and your publishable key, then reload.</p>
    <p class="small-text">The README walks through every step.</p></div></div>`;
}
const GH_ICON = '<svg width="22" height="22" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';

function showConfirmLink() {
  $app.innerHTML = `<div class="hero"><div class="hero-in">
    <div class="mini-pitch" aria-hidden="true"></div>
    <h1>${esc(APP_NAME)}</h1>
    <p>Tap the button to finish signing in on this device.</p>
    <button class="btn block" data-act="confirm-link">Finish signing in</button>
    <p class="small-text muted" style="margin-top:12px">This extra tap stops work and university email systems from using up your sign-in link when they check it.</p>
    <p style="margin-top:14px"><button class="btn ghost block" data-act="link-cancel">Use a different email</button></p>
  </div></div>`;
}
function showLogin() {
  if (ui.loginEmail) return showCheckEmail(ui.loginEmail);
  $app.innerHTML = `<div class="hero"><div class="hero-in">
    <div class="mini-pitch" aria-hidden="true"></div>
    <h1>${esc(APP_NAME)}</h1>
    <p>Fair teams, final scores and proper stats for the weekly game.</p>
    ${pendingInvite() ? '<p class="notice" role="status">You\'ve been invited! Enter your email below to join. Your games and stats will be linked to you.</p>' : ''}
    ${(linkError && !ui.linkErrorShown) || ui.linkExpired ? '<p class="notice" role="alert">That sign-in link has expired or was already used. Enter your email to get a new one, or use the code from the email.</p>' : ''}
    <form data-form="send-link" class="login-form">
      <label class="field"><span>Your email</span>
        <input type="email" id="login-email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="you@example.com" required></label>
      <button class="btn block" type="submit">Email me a sign-in link</button>
    </form>
    <p class="small-text muted" style="margin-top:12px">No password needed. You'll stay signed in on this device.</p>
    ${(() => { const d = deviceInfo(); return d.os === 'ios' && !d.standalone && d.browser !== 'inapp'
      ? `<p class="small-text muted home-tip">On an iPhone? Add ${esc(APP_NAME)} to your Home Screen first (menu <b>☰</b> → Share ${SHARE_ICON} → Add to Home Screen), then sign in from the new icon, so you only sign in once.</p>` : ''; })()}
    ${ENABLE_GITHUB ? `<p class="or">or</p><button class="btn ghost block" data-act="login-github">${GH_ICON} Continue with GitHub</button>` : ''}
  </div></div>`;
  ui.linkErrorShown = true;
  ui.linkExpired = false;
}
function showCheckEmail(email) {
  $app.innerHTML = `<div class="hero"><div class="hero-in">
    <h1>Check your email</h1>
    <p>We sent a sign-in link to <b>${esc(email)}</b>. Tap it to get in.</p>
    <form data-form="verify" class="login-form">
      <label class="field"><span>Or type the code from the email</span>
        <input type="text" id="login-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" style="text-align:center;font:700 26px var(--display);letter-spacing:.2em"></label>
      <button class="btn block" type="submit">Sign in with code</button>
    </form>
    <p class="small-text muted" style="margin-top:12px">On an iPhone home-screen app, use the code: the link opens in Safari instead. Nothing there? Check your spam folder.</p>
    <p style="margin-top:14px"><button class="btn ghost block" data-act="other-email">Use a different email</button></p>
  </div></div>`;
}
function showNamePrompt() {
  const p = state.profile;
  $app.innerHTML = `<div class="hero"><div class="hero-in">
    <h1>What should we call you?</h1>
    <p>This is the name your friends see on the pitch and in the stats.</p>
    <form data-form="name" class="login-form">
      <label class="field"><span>Your name</span>
        <input type="text" id="my-name" maxlength="40" autocomplete="name" placeholder="e.g. Sam Carter" value="" required></label>
      <button class="btn block" type="submit">Continue</button>
    </form>
    <p class="small-text muted" style="margin-top:12px">Signed in as ${esc(p.email || '@' + p.github_username)}</p>
  </div></div>`;
}
function showPending() {
  const p = state.profile;
  $app.innerHTML = `<div class="hero"><div class="hero-in">
    <div style="display:flex;justify-content:center;margin-bottom:14px">${disc(p).replace('class="disc"', 'class="disc" style="width:72px;height:72px;font-size:28px"')}</div>
    <h1>Waiting for approval</h1>
    <p>You're signed in as <b>${esc(p.display_name)}</b> (${esc(p.email || '@' + p.github_username)}). An organiser needs to approve you before you can see the games. Let them know you've signed up.</p>
    <p><button class="btn block" data-act="reload">Check again</button></p>
    <p><button class="btn ghost block" data-act="signout-now">Sign out</button></p>
  </div></div>`;
}
function showNoProfile() {
  $app.innerHTML = `<div class="hero"><div class="hero-in"><h1>No profile found</h1>
    <p>This GitHub account signed in before the database was set up. In Supabase go to <b>Authentication → Users</b>, delete this user, then sign in again.</p>
    <p><button class="btn ghost block" data-act="signout-now">Sign out</button></p></div></div>`;
}

const ICONS = {
  matches: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.5"/></svg>',
  new: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
  admin: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M17 8h4M19 6v4"/></svg>',
};

function renderShell() {
  const me = state.profile;
  const tabs = [['', 'Matches', ICONS.matches]];
  if (isOrganiser()) tabs.push(['new', 'New game', ICONS.new]);
  tabs.push(['stats', 'Stats', ICONS.stats]);
  if (isAdmin()) tabs.push(['admin', 'Admin', ICONS.admin]);
  $app.innerHTML = `<div class="shell">
    <header class="top"><div class="brand"><i></i>${esc(APP_NAME)}</div>
      <a class="me" href="#/me" aria-label="Your profile: ${esc(me.display_name)}">${disc({ name: me.display_name, avatar_url: me.avatar_url })}</a></header>
    <main id="view"></main>
    <nav class="tabs" aria-label="Main"><div class="tabs-inner">
      ${tabs.map(([k, l, i]) => `<a href="#/${k}" data-tab="${k}">${i}<span>${l}</span></a>`).join('')}
    </div></nav></div>`;
}

/* ------------------------------------------------------------------ router */
async function route(keepScroll = false) {
  if (!state.ready) return;
  const view = document.getElementById('view');
  if (!view) return;
  const [seg = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const token = ++routeToken;
  const y = window.scrollY;
  if (seg === 'match' && !keepScroll) delete ui.style[arg]; // forget unsaved name/colour edits when (re)opening a game
  let html;
  try {
    if ((seg === 'new' && !isOrganiser()) || (seg === 'admin' && !isAdmin())) { location.hash = '#/'; return; }
    if ((seg === 'player' && !canSee('player_cards')) || (seg === 'awards' && !canSee('awards')) || (seg === 'awards' && arg === 'edit' && !isAdmin())) { location.hash = '#/stats'; return; }
    if (seg === 'match') html = await viewMatch(arg);
    else if (seg === 'new') html = viewNew();
    else if (seg === 'stats') html = viewStats();
    else if (seg === 'admin') html = viewAdmin();
    else if (seg === 'me') html = viewMe();
    else if (seg === 'player') html = viewPlayer(arg);
    else if (seg === 'awards') html = arg === 'edit' ? viewAwardsEdit() : viewAwards();
    else html = viewMatches();
  } catch (e) { console.error(e); html = `<div class="card empty"><h2>Something went wrong</h2><p>${esc(errMsg(e))}</p></div>`; }
  if (token !== routeToken) return;
  view.innerHTML = html;
  document.querySelectorAll('.tabs a').forEach((a) => {
    const on = a.dataset.tab === (seg === 'match' ? '' : seg === 'player' || seg === 'awards' ? 'stats' : seg);
    a.classList.toggle('on', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  window.scrollTo(0, keepScroll ? y : 0);
}
window.addEventListener('hashchange', () => route());

/* ------------------------------------------------------------ seasons (calendar years) */
const calYear = () => new Date().getFullYear();
// A season ends on 31 December, or earlier if an admin closed it (Release 2.7): app_settings 'season_end_<year>' holds
// its last day, and games after that count towards the next season.
const seasonEnd = (y) => { const v = state.settings?.['season_end_' + y]; return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null; };
const curYear = () => (seasonEnd(calYear()) ? calYear() + 1 : calYear()); // the season being played now
const seasonOver = (y) => y < curYear(); // awards are final and On Fire uses the longest run of the season
const matchYear = (m) => { const y = parseInt(m.played_on.slice(0, 4), 10), e = seasonEnd(y); return e && m.played_on > e ? y + 1 : y; };
function yearsAvailable() {
  const ys = new Set(state.matches.map(matchYear));
  ys.add(curYear());
  return [...ys].sort((a, b) => b - a);
}
function yearPicker() {
  if (!yearsAvailable().includes(ui.year)) ui.year = curYear();
  const note = ui.year < curYear()
    ? (seasonEnd(ui.year) ? `The ${ui.year} season was closed after ${fmtShort(seasonEnd(ui.year))}, so its awards are final. Later games count towards ${ui.year + 1}.` : `${ui.year} is an archived season. Everything starts fresh each 1 January.`)
    : ui.year > calYear() ? `The ${ui.year} season has started: ${ui.year - 1} was closed after ${fmtShort(seasonEnd(ui.year - 1))}, so new games count towards ${ui.year}.`
    : `Games and stats run for the calendar year and start fresh each 1 January. Past seasons stay available here.`;
  return `<div class="years" role="group" aria-label="Season">${yearsAvailable().map((y) =>
    `<button class="${y === ui.year ? 'on' : ''}" data-act="year" data-y="${y}" aria-pressed="${y === ui.year}">${y}</button>`).join('')}</div>
    <p class="muted small-text" style="margin:-4px 0 14px">${note}</p>`;
}

/* ------------------------------------------------------------ view: matches */
// Line-up in the order it was drawn (slot), so the pitch always looks exactly as it did when saved.
function rosterOf(id) {
  return state.mp.filter((r) => r.match_id === id)
    .sort((a, b) => (a.slot ?? 999) - (b.slot ?? 999) || (player(a.player_id)?.name || '').localeCompare(player(b.player_id)?.name || ''));
}

function viewMatches() {
  if (!state.matches.length) {
    return `<h1>Matches</h1><div class="card empty"><h2>No games yet</h2>
      <p>${isOrganiser() ? 'Pick who is playing and draw the first teams.' : 'Once an organiser draws the teams, the game will show up here.'}</p>
      ${isOrganiser() ? '<a class="btn" href="#/new">Draw teams</a>' : ''}</div>`;
  }
  const picker = yearPicker();
  const list = state.matches.filter((m) => matchYear(m) === ui.year);
  if (!list.length) {
    return `<h1>Matches</h1>${picker}<div class="card empty"><h2>No games in ${ui.year} yet</h2>
      <p>${isOrganiser() && ui.year === curYear() ? 'A fresh season. Draw the first teams of the year.' : 'Nothing was played this year.'}</p>
      ${isOrganiser() && ui.year === curYear() ? '<a class="btn" href="#/new">Draw teams</a>' : ''}</div>`;
  }
  return `<h1>Matches</h1>${homeCard()}${pushCard()}${bibsCard()}${picker}${monthGroups(list)}`;
}

/* ------------------------------------------------------------- matches by month */
// The season's games under a heading per month, newest first. The newest month is open, and so is any month
// with something for you to do (score, goals or a vote); older months fold away. Tap a month to open or close it;
// that's remembered while the app is open.
const monthKey = (m) => String(m.played_on).slice(0, 7); // 'YYYY-MM'
function needsMe(m) {
  const done = m.status === 'completed';
  if (!done) return isOrganiser();
  const mine = myPlayer() && rosterOf(m.id).find((r) => r.player_id === myPlayer().id);
  return !!mine && (!mine.goals_recorded || (!m.motm_closed && !state.ballots.has(m.id)));
}
function monthRecord(games) {
  const me = myPlayer()?.id;
  if (!me) return '';
  let w = 0, d = 0, l = 0;
  for (const m of games) {
    if (m.status !== 'completed') continue;
    const r = rosterOf(m.id).find((x) => x.player_id === me);
    if (!r) continue;
    if (m.score_a === m.score_b) d++;
    else if ((m.score_a > m.score_b) === (r.team === 'A')) w++;
    else l++;
  }
  return w + d + l ? `you ${w}W ${d}D ${l}L` : '';
}
function monthGroups(list) {
  const groups = new Map();
  for (const m of list) { const k = monthKey(m); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
  return [...groups].map(([key, games], i) => {
    const name = dateObj(games[0].played_on).toLocaleDateString('en-GB', { month: 'long' });
    const todo = games.some(needsMe);
    const open = ui.months.has(key) ? ui.months.get(key) : i === 0 || todo;
    const rec = monthRecord(games);
    return `<details class="card fold month" data-month="${key}"${open ? ' open' : ''}>
      <summary><h2>${name}</h2><span class="fold-meta"><span>${plural(games.length, 'game')}</span>${rec ? ` · <span>${rec}</span>` : ''}${todo ? ' · <b class="m-todo">to do</b>' : ''}</span><i class="chev" aria-hidden="true"></i></summary>
      <div class="fold-body m-games">${games.map(matchCard).join('')}</div></details>`;
  }).join('');
}

function matchCard(m) {
  const d = dateObj(m.played_on);
  const roster = rosterOf(m.id);
  const mine = myPlayer() && roster.find((r) => r.player_id === myPlayer().id);
  const done = m.status === 'completed';
  const badges = [];
  if (!done) badges.push(isOrganiser() ? '<span class="badge todo">Enter final score</span>' : '<span class="badge">Teams drawn</span>');
  if (done && mine && !mine.goals_recorded) badges.push('<span class="badge todo">Add your goals</span>');
  if (done && mine && !m.motm_closed && !state.ballots.has(m.id)) badges.push('<span class="badge todo">Vote man of the match</span>');
  if (done && m.motm_closed) {
    const w = state.motm.filter((r) => r.match_id === m.id && r.is_winner).map((r) => player(r.player_id)?.name).filter(Boolean);
    if (w.length) badges.push(`<span class="badge win">MOTM: ${esc(w.join(', '))}</span>`);
  }
  const mineTeam = mine?.team;
  const result = done ? (m.score_a === m.score_b ? 'Draw' : (m.score_a > m.score_b) === (mineTeam === 'A') ? (mineTeam ? 'You won' : '') : (mineTeam ? 'You lost' : '')) : '';
  return `<a class="card match" href="#/match/${m.id}">
    <div class="match-row">
      <div class="date-blk"><b>${d.getDate()}</b><span>${d.toLocaleDateString('en-GB', { month: 'short' })}</span></div>
      <div class="match-mid"><div class="fmt">${m.format}-a-side</div>
        <div class="sub">${d.toLocaleDateString('en-GB', { weekday: 'long' })}${result ? ' · ' + result : ''}</div></div>
      ${done ? (() => { const st = matchStyle(m); return `<div class="scoreline" aria-label="${esc(tName(st, 'A'))} ${m.score_a}, ${esc(tName(st, 'B'))} ${m.score_b}"><span class="chip-score tc-${st.A.colour}">${m.score_a}</span><span class="dash">–</span><span class="chip-score tc-${st.B.colour}">${m.score_b}</span></div>`; })() : ''}
    </div>
    ${badges.length ? `<div class="badges">${badges.join('')}</div>` : ''}
  </a>`;
}

/* ------------------------------------------------------------- the pitch */
// Formations, goalkeeper first (the single player at the back), then defence -> attack.
const FORMATIONS = { 5: [1, 2, 2], 6: [1, 3, 2], 7: [1, 3, 3], 8: [1, 3, 3, 1] };
function rowsFor(n) { return FORMATIONS[n] || (n > 1 ? [1, n - 1] : [1]); }

// First names for the pitch. If two players share a first name, add a last initial to both.
function shortNames(ids) {
  const first = ids.map((id) => firstName(player(id)?.name));
  const seen = {};
  first.forEach((n) => { const k = n.toLowerCase(); seen[k] = (seen[k] || 0) + 1; });
  const out = {};
  ids.forEach((id, i) => {
    const parts = String(player(id)?.name || '').trim().split(/\s+/);
    out[id] = seen[first[i].toLowerCase()] > 1 && parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : first[i];
  });
  return out;
}

// One football per goal; 1 or 2 goals show that many balls, 3+ show a single ball with "×n".
function ballsHTML(n) {
  if (!n || n < 1) return '';
  const inner = n <= 2 ? '⚽'.repeat(n) : `⚽<b>×${n}</b>`;
  return `<span class="gl" aria-label="${plural(n, 'goal')}">${inner}</span>`;
}

// Release 2.3: who has the bibs. One row per finished game; who has them now is the latest finished game with someone recorded.
const bibsOf = (mid) => (state.bibs || []).find((r) => r.match_id === mid) || null;
const bibsDate = (d) => dateObj(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
function bibsNow() {
  const done = state.matches.filter((m) => m.status === 'completed').sort((a, b) => (a.played_on < b.played_on ? 1 : a.played_on > b.played_on ? -1 : 0));
  const from = done.find((m) => bibsOf(m.id)) || null;
  return { latest: done[0] || null, from, pid: from ? bibsOf(from.id).player_id : null };
}
// Matches page: who has them, and a nudge on the latest game if nobody's said yet (only to people who can say)
function bibsCard() {
  if (state.bibsMissing || !state.bibs) return '';
  const { latest, from, pid } = bibsNow();
  if (!latest) return '';
  const me = myPlayer()?.id;
  const ask = latest !== from && (canManage(latest) || (me && rosterOf(latest.id).some((r) => r.player_id === me)));
  if (!pid && !ask) return '';
  const who = pid === me ? 'You have' : `<b>${esc(pname(pid))}</b> has`;
  return `<section class="card bibs-card"><p>🎽 ${pid ? `${who} the bibs <span class="muted">(after ${esc(bibsDate(from.played_on))})</span>` : 'Who took the bibs home?'}</p>
    ${ask ? `<a class="btn ghost small" href="#/match/${latest.id}">${pid ? `Who has them after ${esc(bibsDate(latest.played_on))}?` : `Say on the ${esc(bibsDate(latest.played_on))} game`}</a>` : ''}</section>`;
}
// A game that hasn't been played yet: who's bringing them
function bibsNote() {
  if (state.bibsMissing) return '';
  const { from, pid } = bibsNow();
  if (!pid) return '';
  const mine = pid === myPlayer()?.id;
  return `<section class="card bibs-card"><p>🎽 ${mine ? 'You have the bibs' : `<b>${esc(pname(pid))}</b> has the bibs`} <span class="muted">(after ${esc(bibsDate(from.played_on))})</span>.
    ${mine ? 'Don\'t forget to bring them!' : ''}</p></section>`;
}
// A finished game: the organiser picks from a dropdown; a player who played can tick it while nobody is recorded
function bibsSection(m, roster, mine) {
  if (state.bibsMissing) {
    return isAdmin() ? '<section class="card"><h2>🎽 Bibs</h2><p class="small-text warn-note" style="margin:0">Who has the bibs needs a quick database update: run <b>supabase/migration_release_2_3.sql</b> in the Supabase SQL editor.</p></section>' : '';
  }
  const cur = bibsOf(m.id), me = myPlayer()?.id;
  if (canManage(m)) {
    const ids = roster.map((r) => r.player_id).sort((a, b) => pname(a).localeCompare(pname(b)));
    const note = !cur ? 'Who took them home? Pick them here, or anyone who played can tick it themselves.'
      : cur.by_organiser ? `${esc(pname(cur.player_id))} has them. Pick someone else to change it.`
      : `${esc(pname(cur.player_id))} ticked that they have them. Pick someone else to change it.`;
    return `<section class="card bibs"><h2>🎽 Bibs</h2><p class="muted small-text">${note}</p>
      <div class="bibs-row"><select id="bibs-${m.id}" aria-label="Who has the bibs">${cur ? '' : '<option value="">Choose who has them</option>'}${ids.map((pid) => `<option value="${pid}"${cur?.player_id === pid ? ' selected' : ''}>${esc(pname(pid))}</option>`).join('')}</select>
      <button class="btn" data-act="bibs-save" data-m="${m.id}">Save</button></div>
      ${cur ? `<button class="btn ghost small" style="margin-top:10px" data-act="bibs-clear" data-m="${m.id}">Clear</button>` : ''}</section>`;
  }
  if (mine && !cur) {
    return `<section class="card bibs"><h2>🎽 Bibs</h2><p class="muted small-text">Took the bibs home? Tick it so everyone knows who's bringing them next time.</p>
      <button class="btn block" data-act="bibs-claim" data-m="${m.id}">🎽 I've got the bibs</button></section>`;
  }
  if (!cur) return '';
  const p = player(cur.player_id);
  const own = cur.player_id === me;
  const sub = own ? (cur.by_organiser ? 'That\'s you, picked by the organiser. Bring them next time' : 'That\'s you. Bring them next time') : cur.by_organiser ? 'Picked by the organiser' : 'Ticked it themselves';
  return `<section class="card bibs"><h2>🎽 Bibs</h2><ul class="plist"><li>${disc(p)}<div class="who">${esc(p?.name)}<small>${sub}</small></div></li></ul>
    ${own && !cur.by_organiser ? `<button class="btn ghost small" style="margin-top:10px" data-act="bibs-undo" data-m="${m.id}">Undo</button>` : ''}
    ${mine && !own ? '<p class="muted small-text" style="margin:8px 0 0">Only the organiser can change it now.</p>' : ''}</section>`;
}
// Game awards (Release 2.2 Screamer; 2.5 Bicycle kick and Header). key = match_awards.award; stat = playerSummary field.
const GAME_AWARDS = [
  { key: 'screamer', icon: '🚀', name: 'Screamer', many: 'Screamers', stat: 'screamers', what: 'the goal of the game' },
  { key: 'bicycle', icon: '🚲', name: 'Bicycle kick', many: 'Bicycle kicks', stat: 'bicycles', what: 'a bicycle kick goal' },
  { key: 'header', icon: 'header', name: 'Header', many: 'Headers', stat: 'headers', what: 'the header of the game' },
];
// The Header icon has no emoji, so it's a small drawing, stored as the icon name 'header'. icoHTML() shows any award icon
// (an emoji, or the drawing); icoText() is for places that can only hold text, like WhatsApp messages.
const HEADER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M2 64c1.5-11 9.5-16.5 21-16.5S42.5 53 44 64z" fill="#1e63c6"/><path d="M16 45h13v6.5a6.5 6.5 0 0 1-13 0z" fill="#d9a57c"/><circle cx="23" cy="36" r="17" fill="#f2c29b"/><path d="M6.2 34C6 21 15 15.8 24.5 17c-1.6 3.4-5.2 6-10.2 6.8 1.4 3.8.1 8.6-3.8 10.8-1.9 1-3.6.7-4.3-.6z" fill="#5a3a22"/><path d="M39.6 37.5l3.2 1.8-3 1.6z" fill="#e8b089"/><circle cx="31.5" cy="34.5" r="2.2" fill="#2b1d14"/><path d="M31.5 43.5q3.2 1.6 6 0" fill="none" stroke="#8a4b2c" stroke-width="2" stroke-linecap="round"/><clipPath id="b"><circle cx="48" cy="18.5" r="13.5"/></clipPath><circle cx="48" cy="18.5" r="13.5" fill="#fff"/><g clip-path="url(#b)" fill="#1b1b1b"><path d="M48.0 13.5L52.8 17.0L50.9 22.5L45.1 22.5L43.2 17.0z"/><path d="M52.0 8.9L46.5 10.8L43.0 6.0L46.5 1.2L52.0 3.1zM58.3 19.4L54.9 14.6L58.3 9.9L63.9 11.7L63.9 17.6zM50.3 28.6L53.8 23.9L59.4 25.7L59.4 31.6L53.8 33.4zM39.1 23.9L44.7 25.7L44.7 31.6L39.1 33.4L35.7 28.6zM40.2 11.7L40.2 17.6L34.6 19.4L31.1 14.6L34.6 9.9z"/></g><circle cx="48" cy="18.5" r="13.5" fill="none" stroke="#1b1b1b" stroke-width="2"/><path d="M30 21.5l3.4 2.4M33.6 16.8l1.6 3.8M27.5 26.5l4 .8" stroke="#ffb703" stroke-width="2.4" stroke-linecap="round"/></svg>';
const icoHTML = (icon) => (icon === 'header' ? `<span class="ico-img" role="img" aria-label="Header">${HEADER_SVG}</span>` : esc(icon));
const icoText = (icon) => (icon === 'header' ? '⚽' : icon);
const HEADER_IMG = new Image(); HEADER_IMG.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(HEADER_SVG.replace('<svg ', '<svg width="128" height="128" '));
const gaOf = (mid, key) => (state.matchAwards || []).find((r) => r.match_id === mid && r.award === key)?.player_id || null;
const screamerOf = (mid) => gaOf(mid, 'screamer');
const awardsFor = (mid, pid) => GAME_AWARDS.filter((a) => gaOf(mid, a.key) === pid);
// Own goals (Release 2.6): for_team is the team it counts for; player_id the opponent who scored it (or null)
const ogsOf = (mid) => (state.ownGoals || []).filter((r) => r.match_id === mid);
const ogTeam = (mid, team) => ogsOf(mid).filter((r) => r.for_team === team).length;
const ogBy = (mid, pid) => ogsOf(mid).filter((r) => r.player_id === pid).length;
const motmWinners = (m) => (m?.motm_closed ? new Set(state.motm.filter((r) => r.match_id === m.id && r.is_winner).map((r) => r.player_id)) : new Set());

function pitchHTML(teamA, teamB, { animate = false, score = null, style = freshStyle(), goals = null, motm = null, links = false, gaMatch = null, ogs = null } = {}) {
  const me = myPlayer()?.id;
  const label = shortNames([...teamA, ...teamB]);
  const half = (team, ids) => {
    // Fill the formation back-to-front (first player drawn = back row), then draw it facing the right way:
    // The first team defends the top goal, the second team the bottom goal.
    let k = 0;
    const lines = rowsFor(ids.length).map((count) => ids.slice(k, (k += count)));
    const shown = team === 'B' ? [...lines].reverse() : lines;
    const html = shown.map((line) => `<div class="row">${line.map((id) => {
      const p = player(id);
      const i = ids.indexOf(id) * 2 + (team === 'B' ? 1 : 0);
      return `<${links ? `a href="#/player/${id}"` : 'div'} class="tok ${team}${id === me ? ' me' : ''}" style="--i:${i}">${disc(p)}${motm?.has(id) ? '<span class="mo" title="Man of the match" aria-label="Man of the match">★</span>' : ''}${gaMatch ? ((ga) => (ga.length ? `<span class="rks" title="${ga.map((a) => a.name).join(', ')}" aria-label="${ga.map((a) => a.name).join(', ')}">${ga.map((a) => `<span class="rk">${icoHTML(a.icon)}</span>`).join('')}</span>` : ''))(awardsFor(gaMatch, id)) : ''}${goals ? ballsHTML(goals[id]) : ''}${ogs?.[id] ? `<span class="og" title="${plural(ogs[id], 'own goal')}" aria-label="${plural(ogs[id], 'own goal')}">OG${ogs[id] > 1 ? `×${ogs[id]}` : ''}</span>` : ''}<span class="nm">${esc(label[id])}</span></${links ? 'a' : 'div'}>`;
    }).join('')}</div>`).join('');
    const bd = style[team].badge;
    return `<div class="half ${team} tc-${style[team].colour}">${bd ? `<span class="half-mark" aria-hidden="true">${badgeSVG(bd, 150)}</span>` : ''}<span class="team-tag${bd ? ' has-badge' : ''}">${badgeSVG(bd, 24)}<span class="tt-name">${esc(tName(style, team))}</span></span>${html}</div>`;
  };
  return `<div class="pitch-wrap"><div class="pitch${animate ? ' animate' : ''}" role="img" aria-label="Teams: ${esc(teamA.map((i) => player(i)?.name).join(', '))} versus ${esc(teamB.map((i) => player(i)?.name).join(', '))}">
    <div class="lines"></div><div class="box top"></div><div class="box bot"></div>
    ${half('A', teamA)}${half('B', teamB)}
    ${score ? `<div class="mid-score">${badgeSVG(style.A.badge, 34)}<span class="chip-score tc-${style.A.colour}">${score[0]}</span><span class="dash">–</span><span class="chip-score tc-${style.B.colour}">${score[1]}</span>${badgeSVG(style.B.badge, 34)}</div>` : ''}
  </div></div>`;
}

/* --------------------------------------------------------------- view: match */
// A game's boxes fold away like Admin's sections and the months. A box with something for you to do starts open;
// tap a heading to open or close it, and that's remembered while the app is open. Takes a box as the other functions
// build it (<section class="card"><h2>Title</h2>…</section>) and returns it as a folding one; a box without a heading
// (like "Teams are set") stays as it is.
const TODO_META = '<b class="m-todo">to do</b>';
function matchFold(m, key, html, meta = '', open = false, force = false) {
  if (!html) return '';
  const mt = /^\s*<section class="card([^"]*)"([^>]*)>([\s\S]*?)<h2>([\s\S]*?)<\/h2>([\s\S]*)<\/section>\s*$/.exec(html);
  if (!mt) return html;
  const [, cls, attrs, before, title, body] = mt;
  const k = m.id + ':' + key;
  const isOpen = force || (ui.mfold.has(k) ? ui.mfold.get(k) : open);
  return `<details class="card fold mbox${cls}" data-mfold="${k}"${attrs}${isOpen ? ' open' : ''}>
    <summary><h2>${title}</h2><span class="fold-meta">${meta}</span><i class="chev" aria-hidden="true"></i></summary>
    <div class="fold-body">${before}${body}</div></details>`;
}
const metaJoin = (...parts) => parts.filter(Boolean).map((p) => (p.startsWith('<b') ? p : `<span>${esc(p)}</span>`)).join(' · ');

async function viewMatch(id) {
  const m = state.matches.find((x) => x.id === id);
  if (!m) return `<a class="back" href="#/">← Matches</a><div class="card empty"><h2>Game not found</h2></div>`;
  const roster = rosterOf(id);
  const A = roster.filter((r) => r.team === 'A');
  const B = roster.filter((r) => r.team === 'B');
  const done = m.status === 'completed';
  const me = myPlayer();
  const mine = me && roster.find((r) => r.player_id === me.id);
  const org = canManage(m);
  const admin = isAdmin();

  let progress = null;
  if (done && !m.motm_closed) {
    const { data } = await sb.rpc('motm_progress', { p_match: id });
    progress = data?.[0] || null;
  }
  let waiting = null; // who still has to vote: admins and this game's organiser only (never who anyone voted for)
  if (done && !m.motm_closed && org) {
    const { data, error } = await sb.rpc('motm_waiting', { p_match: id });
    waiting = error ? null : (data || []).map((r) => r.player_id);
  }

  const head = `<a class="back" href="#/">← Matches</a>
    <h1>${m.format}-a-side</h1><p class="muted" style="margin:-8px 0 4px">${esc(fmtLong(m.played_on))}</p>
    ${drawnBy(m) ? `<p class="muted small-text">Teams drawn by ${esc(drawnBy(m))}</p>` : ''}`;

  const st = matchStyle(m);
  const pitch = pitchHTML(A.map((r) => r.player_id), B.map((r) => r.player_id), {
    score: done ? [m.score_a, m.score_b] : null, style: st,
    goals: done ? Object.fromEntries(roster.filter((r) => r.goals_recorded && r.goals > 0).map((r) => [r.player_id, r.goals])) : null,
    ogs: done ? Object.fromEntries(roster.map((r) => [r.player_id, ogBy(id, r.player_id)]).filter(([, n]) => n)) : null,
    motm: done ? motmWinners(m) : null, links: done && canSee('player_cards'), gaMatch: done ? id : null,
  });

  let scoreCard = '';
  // any organiser can enter the final score; only this game's organiser (or an admin) can correct it afterwards
  if (org || (!done && isOrganiser())) {
    scoreCard = `<section class="card"><h2>${done ? 'Final score' : 'Enter the final score'}</h2>
      <div class="score-entry">
        <label class="tc-${st.A.colour}"><span class="lbl-name"><i class="tdot"></i>${esc(tName(st, 'A'))}</span><input class="num" id="sa" type="number" inputmode="numeric" min="0" max="99" value="${done ? m.score_a : ''}" placeholder="0"></label>
        <span class="dash">–</span>
        <label class="tc-${st.B.colour}"><span class="lbl-name"><i class="tdot"></i>${esc(tName(st, 'B'))}</span><input class="num" id="sb" type="number" inputmode="numeric" min="0" max="99" value="${done ? m.score_b : ''}" placeholder="0"></label>
      </div>
      <button class="btn block" data-act="save-score" data-m="${id}">${done ? 'Update score' : 'Save final score'}</button></section>`;
  } else if (!done) {
    scoreCard = `<section class="card"><p class="muted" style="margin:0">Teams are set. The organiser will add the final score after the game.</p></section>`;
  }

  let goalsCard = '';
  if (done) {
    const team = (t, rows, score) => {
      const logged = rows.filter((r) => r.goals_recorded).reduce((s, r) => s + r.goals, 0) + ogTeam(m.id, t);
      return `<div class="sub-h tc-${st[t].colour}"><i class="tdot"></i>${esc(tName(st, t))}<small>${logged} of ${score} goals accounted for</small></div>
        <ul class="plist">${rows.map((r) => goalRow(r, m)).join('')}</ul>${ownGoalsBlock(m, t, rows, t === 'A' ? B : A, (Number(score) || 0) - logged, mine)}`;
    };
    goalsCard = `<section class="card"><h2>Goals</h2>
      <p class="muted small-text">${org ? 'Players add their own goals. As this is your game, you can fill in for anyone.' : mine ? 'Add the goals you scored. The organiser who drew this game can fill in for anyone.' : 'Each player records their own goals.'}</p>
      ${team('A', A, m.score_a)}${team('B', B, m.score_b)}</section>`;
  }

  let motmCard = '';
  if (done) motmCard = motmSection(m, roster, mine, progress);
  let screamerCard = done ? screamerSection(m, roster) : '';
  let bibsCardM = done ? bibsSection(m, roster, mine) : bibsNote();
  let rulesCard = rulesSummary(m);
  let styleCard = '';
  if (org) { ui.style[m.id] ||= matchStyle(m); styleCard = teamStyleCard(m.id, ui.style[m.id], m.id); }
  let shareCard = shareSection(m);
  let chaseCard = done && org ? chaseSection(m, roster, waiting) : '';

  // fold each box: a short summary on the right, and open if there's something for you to do
  {
    const total = (Number(m.score_a) || 0) + (Number(m.score_b) || 0);
    const logged = roster.filter((r) => r.goals_recorded).reduce((s, r) => s + (Number(r.goals) || 0), 0) + ogsOf(id).length;
    const myGoals = done && mine && !mine.goals_recorded;
    const myVote = done && mine && !m.motm_closed && !state.ballots.has(id);
    const winners = [...motmWinners(m)].map(pname);
    const motmMeta = m.motm_closed ? (winners.length ? winners.join(', ') : 'No votes')
      : myVote ? TODO_META : mine && state.ballots.has(id) ? 'Your vote is in'
      : progress ? `${progress.voted} of ${progress.eligible} voted` : '';
    const gaGiven = done ? GAME_AWARDS.filter((a) => gaOf(id, a.key)) : [];
    const scrMeta = gaGiven.length ? gaGiven.map((a) => `<span>${icoHTML(a.icon)} ${esc(pname(gaOf(id, a.key)))}</span>`).join(' · ') : metaJoin(canManage(m) ? (state.matchAwardsMissing ? 'needs an update' : 'Optional') : '');
    const r = matchRules(m);
    const nRules = (r?.together?.length || 0) + (r?.apart?.length || 0);
    const member = (pid) => !!player(pid)?.profile_id;
    const gTodo = roster.filter((x) => !x.goals_recorded && member(x.player_id)).length, vTodo = (waiting || []).length;
    chaseCard = matchFold(m, 'chase', chaseCard, metaJoin(gTodo ? `${gTodo} to add goals` : '', vTodo ? `${vTodo} to vote` : ''), true);
    shareCard = matchFold(m, 'share', shareCard, 'WhatsApp', !done);
    rulesCard = matchFold(m, 'rules', rulesCard, plural(nRules, 'rule'));
    scoreCard = matchFold(m, 'score', scoreCard, done ? `${m.score_a}–${m.score_b}` : TODO_META, !done);
    goalsCard = matchFold(m, 'goals', goalsCard, myGoals ? TODO_META : total ? `${logged} of ${plural(total, 'goal')}` : 'No goals', myGoals);
    motmCard = matchFold(m, 'motm', motmCard, metaJoin(motmMeta), myVote);
    screamerCard = matchFold(m, 'screamer', screamerCard, scrMeta, !!state.matchAwardsMissing);
    if (done) {
      const bc = bibsOf(id), canSay = org || !!mine;
      const isLatest = bibsNow().latest?.id === id;
      bibsCardM = matchFold(m, 'bibs', bibsCardM, metaJoin(bc ? pname(bc.player_id) : canSay ? 'Who has them?' : ''), !!state.bibsMissing || (!bc && canSay && isLatest));
    }
    styleCard = matchFold(m, 'style', styleCard);
  }

  const del = admin || (org && !done) ? `<p style="margin-top:20px"><button class="btn danger block" data-act="delete-match" data-m="${id}">Delete this game</button>${admin ? '' : '<span class="muted small-text" style="display:block;text-align:center;margin-top:6px">You can delete a game you drew until the final score is added.</span>'}</p>` : '';
  const editCard = (org && !done) || (admin && done) ? matchFold(m, 'lineup', lineupEditCard(m, A, B, st), '', false, ui.edit?.m === m.id) : '';
  return done
    ? head + pitch + chaseCard + shareCard + rulesCard + scoreCard + goalsCard + motmCard + screamerCard + bibsCardM + editCard + styleCard + del
    : head + pitch + bibsCardM + editCard + shareCard + rulesCard + scoreCard + goalsCard + motmCard + styleCard + del;
}

// Finished game, for admins and the organiser who drew it: who still has to add goals or vote,
// and (for admins) when each was last on the app.
function seenFor(pid, m) {
  const uid = player(pid)?.profile_id;
  if (!state.seen || !uid) return null;
  const h = state.seen[uid];
  if (!h) return { text: 'Last on: no visit recorded yet', old: true };
  const before = localDay(h.last_at) < m.played_on;
  return { text: `Last on ${seenText(h.last_at)}${h.via === 'home_screen' ? ' (home screen)' : ''}${before ? ' · not since the game' : ''}`, old: before };
}
function chaseSection(m, roster, waiting) {
  const member = (pid) => !!player(pid)?.profile_id;
  const noGoals = roster.filter((r) => !r.goals_recorded).map((r) => r.player_id);
  const goalsTodo = noGoals.filter(member), guestsTodo = noGoals.filter((pid) => !member(pid));
  const voteTodo = waiting || [];
  if (!goalsTodo.length && !guestsTodo.length && !voteTodo.length) return '';
  const line = (pid) => { const s = seenFor(pid, m); return `<li>${disc(player(pid))}<div class="who">${esc(pname(pid))}${s ? `<small class="${s.old ? 'seen-old' : ''}">${esc(s.text)}</small>` : ''}</div></li>`; };
  return `<section class="card chase"><h2>Still to do</h2>
    <p class="muted small-text">Only admins and the organiser who drew this game see this.</p>
    ${goalsTodo.length ? `<div class="sub-h">Goals not added yet<small>${goalsTodo.length}</small></div><ul class="plist">${goalsTodo.map(line).join('')}</ul>` : ''}
    ${guestsTodo.length ? `<p class="muted small-text">Guests without goals: ${guestsTodo.map((pid) => esc(pname(pid))).join(', ')}. Add theirs in Goals below.</p>` : ''}
    ${voteTodo.length ? `<div class="sub-h">Not voted for man of the match yet<small>${voteTodo.length}</small></div><ul class="plist">${voteTodo.map(line).join('')}</ul>` : ''}
    ${goalsTodo.length || voteTodo.length ? `<button class="btn ghost block" data-act="copy-chase" data-m="${m.id}" style="margin-top:10px">Copy a reminder for WhatsApp</button>` : ''}
    ${ui.chaseText?.m === m.id ? `<textarea class="nudge-text" readonly rows="5" aria-label="Reminder to copy" onfocus="this.select()" style="margin-top:10px">${esc(ui.chaseText.text)}</textarea>` : ''}
  </section>`;
}
function drawnBy(m) {
  return state.profiles.find((p) => p.id === m.created_by)?.display_name || '';
}
const ruleText = (type, ids) => type === 'together' ? `${ids.map(pname).join(', ')} play together` : `${pname(ids[0])} and ${pname(ids[1])} play apart`;
// Edit a saved line-up (drop-outs): replace a player, or swap two players between the teams.
function lineupEditCard(m, A, B, st) {
  const ed = ui.edit && ui.edit.m === m.id ? ui.edit : null;
  const done = m.status === 'completed';
  if (!ed) {
    return `<section class="card"><h2>Line-up changes</h2>
      <p class="muted small-text">${done
        ? 'The score is in, but as an admin you can still correct who played. Results, stats and the pitch picture update straight away.'
        : 'Someone dropped out? Swap them for a sub without redrawing. Everyone else stays where they are.'}</p>
      <button class="btn ghost block" data-act="edit-lineup" data-m="${m.id}">Edit line-up</button></section>`;
  }
  const btn = (r) => `<button data-act="edit-pick" data-m="${m.id}" data-pid="${r.player_id}" aria-pressed="${ed.pid === r.player_id}">${disc(player(r.player_id))}<span>${esc(pname(r.player_id))}</span></button>`;
  const teamList = (t, rows) => `<div class="sub-h tc-${st[t].colour}"><i class="tdot"></i>${esc(tName(st, t))}</div><div class="vote-list compact">${rows.map(btn).join('')}</div>`;
  let panel = '';
  if (ed.pid) {
    const pr = [...A, ...B].find((r) => r.player_id === ed.pid);
    if (pr) {
      const nm = esc(pname(ed.pid));
      const inGame = new Set([...A, ...B].map((r) => r.player_id));
      const subs = state.players.filter((p) => p.active && !inGame.has(p.id))
        .sort((a, b) => (!!b.profile_id - !!a.profile_id) || a.name.localeCompare(b.name));
      const other = pr.team === 'A' ? B : A, otherT = pr.team === 'A' ? 'B' : 'A';
      panel = `<div class="merge-panel" id="edit-panel"><h3>Change ${nm}</h3>
        <label class="field"><span>Replace with</span><select id="edit-sub"><option value="">Choose a player…</option>
          ${subs.map((p) => `<option value="${p.id}">${esc(p.name)}${p.profile_id ? '' : ' (guest)'}</option>`).join('')}</select></label>
        <button class="btn block" data-act="edit-replace" data-m="${m.id}">Replace ${nm}</button>
        <div class="inline-add" style="margin-top:10px"><input type="text" id="edit-guest" maxlength="40" placeholder="Or a new guest's name" autocomplete="off" aria-label="New guest's name"><button class="btn ghost" data-act="edit-guest" data-m="${m.id}">Add &amp; replace</button></div>
        <label class="field" style="margin-top:14px"><span>Or swap teams with someone from ${esc(tName(st, otherT))}</span><select id="edit-swap"><option value="">Choose a player…</option>
          ${other.map((r) => `<option value="${r.player_id}">${esc(pname(r.player_id))}</option>`).join('')}</select></label>
        <button class="btn ghost block" data-act="edit-swap" data-m="${m.id}">Swap teams</button></div>`;
    }
  }
  return `<section class="card" id="edit-card"><h2>Edit line-up</h2>
    <p class="muted small-text">${done
      ? 'Tap the player to change. Replacing someone passes their goals and man of the match votes to the new player. Swapping teams updates wins and losses; a moved player\'s goals are cleared to re-enter if they no longer fit the new team\'s score.'
      : 'Tap the player to change. Teams always stay the same size. You can edit until the final score is entered (admins can still correct it afterwards).'}</p>
    ${panel}${teamList('A', A)}${teamList('B', B)}
    <button class="btn block" data-act="edit-done">Done</button></section>`;
}

// Who can see a saved game's draw rules (Admin → Draw rules). Organisers always see them while drawing.
const RULES_VIS = {
  everyone: ['Everyone', 'all players', 'Everyone sees a game\'s draw rules on its page.'],
  organisers: ['Organisers', 'and admins', 'Only organisers and admins see a game\'s draw rules on its page.'],
  nobody: ['Nobody', 'hidden', 'Draw rules aren\'t shown on game pages to anyone. Admins still get them in the backup file.'],
};
const rulesVis = () => (RULES_VIS[state.settings?.draw_rules_visible] ? state.settings.draw_rules_visible : 'everyone');
const canSeeRules = () => rulesVis() === 'everyone' || (rulesVis() === 'organisers' && isOrganiser());
const matchRules = (m) => state.rules?.[m.id] || m.draw_rules || null;
function rulesSummary(m) {
  if (!canSeeRules()) return '';
  const r = matchRules(m);
  if (!r || (!r.together?.length && !r.apart?.length)) return '';
  const items = [...(r.together || []).map((g) => ruleText('together', g)), ...(r.apart || []).map((g) => ruleText('apart', g))];
  return `<section class="card"><h2>Draw rules</h2><p class="muted small-text">These conditions were set before the random draw.${rulesVis() === 'organisers' ? ' Only organisers and admins can see them.' : ''}</p>
    <ul class="rules">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>`;
}
function lineupUrl(m) { return location.origin + location.pathname + '#/match/' + m.id; }
function shareText(m) {
  const roster = rosterOf(m.id);
  const list = (t) => roster.filter((r) => r.team === t).map((r) => '• ' + pname(r.player_id)).join('\n');
  const day = dateObj(m.played_on).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  let t = `⚽ *${APP_NAME}* – ${day}\n${m.format}-a-side\n\n`;
  const st = matchStyle(m);
  if (m.status === 'completed') t += `Final score: ${tName(st, 'A')} ${m.score_a} – ${m.score_b} ${tName(st, 'B')}\n\n`;
  const mw = [...motmWinners(m)].map(pname);
  if (mw.length) t += `⭐ Man of the match: ${mw.join(' & ')}\n\n`;
  if (m.status === 'completed') { const ga = GAME_AWARDS.filter((a) => gaOf(m.id, a.key)).map((a) => `${icoText(a.icon)} ${a.name}: ${pname(gaOf(m.id, a.key))}`); if (ga.length) t += ga.join('\n') + '\n\n'; }
  if (m.status === 'completed') { const og = ogsOf(m.id).map((r) => `OG: ${r.player_id ? pname(r.player_id) : 'not sure who'} (for ${tName(st, r.for_team)})`); if (og.length) t += og.join('\n') + '\n\n'; }
  const bib = m.status === 'completed' ? bibsOf(m.id)?.player_id : bibsNow().pid;
  if (bib && !state.bibsMissing) t += m.status === 'completed' ? `🎽 Bibs: ${pname(bib)} took them home\n\n` : `🎽 Bibs: ${pname(bib)} is bringing them\n\n`;
  t += `${pal(st.A.colour).emoji} *${tName(st, 'A')}*\n${list('A')}\n\n${pal(st.B.colour).emoji} *${tName(st, 'B')}*\n${list('B')}\n\n${lineupUrl(m)}`;
  return t;
}

/* ------------------------------------------------- line-up picture (for WhatsApp) */
const IMG_COLOURS = {
  red: ['#c62828', '#ffffff'], orange: ['#c2410c', '#ffffff'], yellow: ['#f2c200', '#1a1a1a'], green: ['#1b8a3a', '#ffffff'],
  blue: ['#1f5fd6', '#ffffff'], purple: ['#7b3fc4', '#ffffff'], black: ['#1a1a1a', '#ffffff'], white: ['#f4f4f4', '#1a1a1a'],
};
const loadImg = (url) => new Promise((ok) => {
  const i = new Image();
  const t = setTimeout(() => ok(null), 4000);
  i.crossOrigin = 'anonymous';
  i.onload = () => { clearTimeout(t); ok(i); };
  i.onerror = () => { clearTimeout(t); ok(null); };
  i.src = url;
});

// Draws the line-up picture. `data` = { title, line2, line3, score:[a,b]|null, teams:[{name, colour, rows:[[{label, initials, photo(Image|null), goals}]]}, {…}] }
// Rows are listed back-to-front for each team (the first team defends the top goal).
function drawLineupImage(data) {
  const maxRows = Math.max(...data.teams.map((t) => t.rows.length));
  const W = 1080, HEAD = 250, PH = 2 * (365 + 205 * (maxRows - 1)) - 10, H = HEAD + PH + 70;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const FONT = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';
  const BODY = 'Barlow, system-ui, -apple-system, "Segoe UI", sans-serif';
  const fit = (txt, max, size, weight, fam) => { // shrink text to fit a width
    let sz = size; x.font = `${weight} ${sz}px ${fam}`;
    while (x.measureText(txt).width > max && sz > 18) { sz -= 2; x.font = `${weight} ${sz}px ${fam}`; }
    return sz;
  };
  const pill = (cx, cy, txt, bg, fg, size) => {
    x.font = `700 ${size}px ${FONT}`; const w = x.measureText(txt).width + 44, h = size + 22;
    x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect(cx - w / 2 - 4, cy - h / 2 - 4, w + 8, h + 8, h); x.fill();
    x.fillStyle = bg; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, h); x.fill();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, cx, cy + 2);
    return w;
  };

  // page + header
  x.fillStyle = '#edf1f4'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#2f7d4e'; x.fillRect(0, 0, W, HEAD);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  fit(data.title, W - 100, 92, 700, FONT); x.fillText(data.title, W / 2, 112);
  fit(data.line2, W - 100, 46, 600, BODY); x.fillText(data.line2, W / 2, 175);
  x.globalAlpha = .85; fit(data.line3 || '', W - 100, 38, 500, BODY); x.fillText(data.line3 || '', W / 2, 226); x.globalAlpha = 1;

  x.fillStyle = '#245f3b'; x.fillRect(0, HEAD - 6, W, 6);
  // pitch
  const py = HEAD, pm = 30;
  x.fillStyle = '#2f7d4e'; x.fillRect(0, py, W, PH + 70);
  for (let i = 0; i * 88 < PH + 70; i++) { x.fillStyle = i % 2 ? '#388a5a' : '#2f7d4e'; x.fillRect(0, py + i * 88, W, 88); }
  x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 5;
  const top = py + pm, bot = py + PH + 70 - pm, mid = (top + bot) / 2;
  x.strokeRect(pm, top, W - 2 * pm, bot - top);
  x.beginPath(); x.moveTo(pm, mid); x.lineTo(W - pm, mid); x.stroke();
  x.beginPath(); x.arc(W / 2, mid, 110, 0, Math.PI * 2); x.stroke();
  x.strokeRect(W / 2 - 200, top, 400, 120); x.strokeRect(W / 2 - 200, bot - 120, 400, 120);

  const halfH = (bot - top) / 2;
  data.teams.forEach((tm, ti) => { // each team's badge, faint, in the middle of its half
    if (!tm.badge) return;
    // drawn on its own canvas with no shadow, then copied on faded: the same faint mark on every phone
    const size = Math.round(Math.min(520, halfH * .8)), off = document.createElement('canvas'); off.width = off.height = size;
    if (!drawBadge(off.getContext('2d'), tm.badge, size / 2, size / 2, size, true)) return;
    x.save(); x.globalAlpha = .18; x.drawImage(off, W / 2 - size / 2, (ti === 0 ? top + halfH / 2 : mid + halfH / 2) - size / 2); x.restore();
  });
  data.teams.forEach((tm, ti) => {
    const [bg, fg] = IMG_COLOURS[tm.colour] || IMG_COLOURS.blue;
    const rows = ti === 1 ? [...tm.rows].reverse() : tm.rows;
    // keep rows clear of the goal end, the tag, and the halfway circle/score
    const first = ti === 0 ? top + 165 : mid + 205, last = ti === 0 ? mid - 205 : bot - 165;
    rows.forEach((row, ri) => {
      const cy = rows.length === 1 ? (first + last) / 2 : first + ((last - first) * ri) / (rows.length - 1);
      row.forEach((p, pi) => {
        const cx = (W * (pi + 0.5)) / row.length, r = 52;
        x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 12; x.shadowOffsetY = 4;
        x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, r + 8, 0, Math.PI * 2); x.fill(); x.restore();
        x.fillStyle = bg; x.beginPath(); x.arc(cx, cy, r + 6, 0, Math.PI * 2); x.fill();
        x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
        x.fillStyle = '#fff'; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        if (p.photo) {
          const sd = Math.min(p.photo.width, p.photo.height);
          x.drawImage(p.photo, (p.photo.width - sd) / 2, (p.photo.height - sd) / 2, sd, sd, cx - r, cy - r, 2 * r, 2 * r);
        } else {
          x.fillStyle = '#14213d'; x.font = `700 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText(p.initials, cx, cy + 3);
        }
        x.restore();
        // man of the match: gold star badge, top-left of the circle
        if (p.motm) {
          const sx = cx - r + 2, sy = cy - r + 2;
          x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6; x.shadowOffsetY = 2;
          x.fillStyle = '#f5b301'; x.beginPath(); x.arc(sx, sy, 24, 0, Math.PI * 2); x.fill(); x.restore();
          x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.arc(sx, sy, 24, 0, Math.PI * 2); x.stroke();
          x.fillStyle = '#ffffff'; x.font = `700 30px ${BODY}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★', sx, sy + 2);
        }
        // name
        x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        const sz = fit(p.label, Math.min(300, W / row.length - 20), 34, 600, BODY);
        x.save(); x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 6; x.shadowOffsetY = 2;
        x.fillStyle = '#fff'; x.font = `600 ${sz}px ${BODY}`; x.fillText(p.label, cx, cy + r + 42); x.restore();
        // goals: one ball each up to 2, then ball ×n
        if (p.goals > 0) {
          const txt = p.goals <= 2 ? '⚽'.repeat(p.goals) : `⚽ ×${p.goals}`;
          x.font = `34px ${BODY}`; const w = x.measureText(txt).width + 22;
          const bx = cx + r - 8, by = cy - r - 12;
          x.fillStyle = 'rgba(255,255,255,.96)'; x.beginPath(); x.roundRect(bx, by - 22, w, 44, 22); x.fill();
          x.fillStyle = '#14213d'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(txt, bx + 11, by + 2);
        }
      });
    });
    // team tag
    const tagY = ti === 0 ? top + 52 : bot - 52;
    const tx = drawBadge(x, tm.badge, 60 + 38, tagY, 84) ? 60 + 90 : 60; // the team's badge, then its name
    x.font = `700 40px ${FONT}`; const tw = Math.min(x.measureText(tm.name).width + 44, W - 140 - (tx - 60));
    x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect(tx - 4, tagY - 30 - 4, tw + 8, 68, 34); x.fill();
    x.fillStyle = bg; x.beginPath(); x.roundRect(tx, tagY - 30, tw, 60, 30); x.fill();
    x.fillStyle = fg; x.textAlign = 'left'; x.textBaseline = 'middle';
    fit(tm.name, tw - 36, 40, 700, FONT); x.fillText(tm.name, tx + 22, tagY + 2);
  });

  // score in the middle
  if (data.score) {
    const ca = IMG_COLOURS[data.teams[0].colour] || IMG_COLOURS.blue, cb = IMG_COLOURS[data.teams[1].colour] || IMG_COLOURS.blue;
    pill(W / 2 - 100, mid, String(data.score[0]), ca[0], ca[1], 64);
    pill(W / 2 + 100, mid, String(data.score[1]), cb[0], cb[1], 64);
    drawBadge(x, data.teams[0].badge, W / 2 - 250, mid, 96); drawBadge(x, data.teams[1].badge, W / 2 + 250, mid, 96);
    x.fillStyle = '#fff'; x.font = `700 60px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('–', W / 2, mid + 2);
  }
  return c;
}

async function buildLineupImage(m) {
  const roster = rosterOf(m.id);
  const st = matchStyle(m);
  const ids = roster.map((r) => r.player_id);
  const label = shortNames(ids);
  const done = m.status === 'completed';
  try { await document.fonts?.load(`700 40px "Barlow Condensed"`); await document.fonts?.load(`600 30px Barlow`); } catch { /* fall back to system fonts */ }
  const photos = {};
  await Promise.all([badgeImage(st.A.badge), badgeImage(st.B.badge)]);
  await Promise.all(ids.map(async (id) => { const u = player(id)?.avatar_url; if (u) photos[id] = await loadImg(u); }));
  const winners = motmWinners(m);
  const make = (usePhotos) => {
    const team = (t) => {
      const mine = roster.filter((r) => r.team === t);
      let k = 0;
      const rows = rowsFor(mine.length).map((n) => mine.slice(k, (k += n)).map((r) => ({
        label: label[r.player_id], initials: initials(player(r.player_id)?.name),
        photo: usePhotos ? photos[r.player_id] || null : null,
        goals: done && r.goals_recorded ? r.goals : 0,
        motm: done && winners.has(r.player_id),
      })));
      return { name: tName(st, t), colour: st[t].colour, badge: st[t].badge, rows };
    };
    return drawLineupImage({
      title: APP_NAME,
      line2: dateObj(m.played_on).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
      line3: `${m.format}-a-side`,
      score: done ? [m.score_a, m.score_b] : null,
      teams: [team('A'), team('B')],
    });
  };
  const toBlob = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));
  let blob;
  try { blob = await toBlob(make(true)); } catch { blob = null; }   // a photo that blocks export: retry without photos
  if (!blob) blob = await toBlob(make(false));
  return blob;
}

async function lineupChange(el, fn, args, okMsg) {
  await busy(el, async () => {
    const { error } = await sb.rpc(fn, args);
    if (error) throw error;
    toast(okMsg);
    ui.edit = { m: args.p_match, pid: null };
    await refresh();
  });
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function shareCaption(m) {
  const day = dateObj(m.played_on).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const st = matchStyle(m);
  let t = `⚽ *${APP_NAME}* – ${day}\n${m.format}-a-side`;
  if (m.status === 'completed') t += `\nFinal score: ${tName(st, 'A')} ${m.score_a} – ${m.score_b} ${tName(st, 'B')}`;
  const mw = [...motmWinners(m)].map(pname);
  if (mw.length) t += `\n⭐ Man of the match: ${mw.join(' & ')}`;
  if (m.status === 'completed') GAME_AWARDS.forEach((a) => { if (gaOf(m.id, a.key)) t += `\n${icoText(a.icon)} ${a.name}: ${pname(gaOf(m.id, a.key))}`; });
  if (m.status === 'completed') ogsOf(m.id).forEach((r) => { t += `\nOG: ${r.player_id ? pname(r.player_id) : 'not sure who'} (for ${tName(st, r.for_team)})`; });
  const bib = m.status === 'completed' ? bibsOf(m.id)?.player_id : bibsNow().pid;
  if (bib && !state.bibsMissing) t += m.status === 'completed' ? `\n🎽 Bibs: ${pname(bib)} took them home` : `\n🎽 Bibs: ${pname(bib)} is bringing them`;
  return `${t}\n\n${lineupUrl(m)}`;
}

function shareSection(m) {
  const done = m.status === 'completed';
  const mode = ui.shareMode === 'image' ? 'image' : 'text';
  return `<section class="card"><h2>${done ? 'Share the result' : 'Share the line-up'}</h2>
    <div class="seg two" style="margin:4px 0 12px">
      <button class="${mode === 'text' ? 'on' : ''}" data-act="share-mode" data-v="text" aria-pressed="${mode === 'text'}">Text list<small>names as a message</small></button>
      <button class="${mode === 'image' ? 'on' : ''}" data-act="share-mode" data-v="image" aria-pressed="${mode === 'image'}">Picture<small>the pitch with players</small></button>
    </div>
    ${mode === 'text' ? `<p class="muted small-text">Opens WhatsApp with the teams ready to send. You choose the chat.</p>
    <div class="btn-row">
      <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(shareText(m))}" target="_blank" rel="noopener">Share to WhatsApp</a>
      <button class="btn ghost" data-act="copy-lineup" data-m="${m.id}">Copy text</button>
    </div>` : `<p class="muted small-text">Makes a picture of the pitch. Choose WhatsApp (and the chat) from the share menu. The message starts with ${esc(APP_NAME)}, the date and the format.</p>
    <div class="btn-row">
      <button class="btn wa" data-act="share-image" data-m="${m.id}">Share picture</button>
      <button class="btn ghost" data-act="save-image" data-m="${m.id}">Save picture</button>
    </div>`}</section>`;
}

function teamGoalsRecorded(matchId, team, excludePlayerId = null) {
  return rosterOf(matchId)
    .filter((r) => r.team === team && r.player_id !== excludePlayerId && r.goals_recorded)
    .reduce((sum, r) => sum + (Number(r.goals) || 0), 0) + ogTeam(matchId, team);
}

// Own goals (Release 2.6) for one team in a finished game's Goals box: scored by the other team's players into their
// own net, so they count for this team. Anyone who played can add one; whoever added it or the organiser can remove it.
function ownGoalsBlock(m, t, rows, opp, room, mine) {
  if (state.ogMissing) return '';
  const st = matchStyle(m), ogs = ogsOf(m.id).filter((r) => r.for_team === t);
  const canAdd = canManage(m) || !!mine, uid = state.session?.user?.id;
  if (!ogs.length && !canAdd) return '';
  const list = ogs.length ? `<ul class="og-list">${ogs.map((r) => `<li><span class="og-tag">OG</span><span class="og-who">${r.player_id ? esc(pname(r.player_id)) : 'Not sure who'}</span>${
    canManage(m) || (uid && r.added_by === uid) ? `<button class="btn ghost small" data-act="og-remove" data-id="${r.id}" aria-label="Remove this own goal">Remove</button>` : ''}</li>`).join('')}</ul>` : '';
  const add = canAdd && room > 0 ? `<div class="og-add"><select id="og-${m.id}-${t}" aria-label="Who scored the own goal for ${esc(tName(st, t))}">
      <option value="">Who scored it?</option>${opp.map((r) => `<option value="${r.player_id}">${esc(pname(r.player_id))}</option>`).join('')}<option value="none">Not sure who</option></select>
      <button class="btn small" data-act="og-add" data-m="${m.id}" data-t="${t}">Add own goal</button></div>` : '';
  return `<div class="og-block"><div class="og-head">Own goals for ${esc(tName(st, t))}<small>scored by ${esc(tName(st, t === 'A' ? 'B' : 'A'))} into their own net</small></div>${list}${add}</div>`;
}

function goalRow(r, m) {
  const p = player(r.player_id);
  const me = myPlayer();
  const isMe = me && me.id === r.player_id;
  const canEdit = canManage(m) || isMe;
  const teamScore = Number(r.team === 'A' ? m.score_a : m.score_b) || 0;
  const otherGoals = teamGoalsRecorded(m.id, r.team, r.player_id);
  const max = Math.max(0, teamScore - otherGoals);
  const right = canEdit
    ? `<input class="num" type="number" inputmode="numeric" min="0" max="${max}" value="${r.goals_recorded ? r.goals : ''}" placeholder="0" data-goals="${r.player_id}" aria-label="Goals scored by ${esc(p?.name)}">
       <button class="btn small" data-act="save-goals" data-m="${m.id}" data-pid="${r.player_id}">Save</button>`
    : `<span class="goalsval">${r.goals_recorded ? r.goals : '–'}</span>`;
  return `<li>${disc(p)}<div class="who">${esc(p?.name)}${isMe ? '<small>You</small>' : (!p?.profile_id ? '<small>Guest</small>' : '')}</div>${right}</li>`;
}

// Game awards (Release 2.5): the Screamer, Bicycle kick and Header. Each is optional, one player per award per game,
// given by the organiser who drew the game (or an admin): pick the award, then the player. Nothing given means nothing
// shows for players and nobody is told.
function screamerSection(m, roster) {
  const given = GAME_AWARDS.map((a) => ({ a, pid: gaOf(m.id, a.key) })).filter((x) => x.pid);
  const link = (pid) => (canSee('player_cards') ? `<a href="#/player/${pid}">${esc(pname(pid))}</a>` : esc(pname(pid)));
  const list = (manage) => (given.length ? `<ul class="plist ga-list">${given.map((x) =>
    `<li>${disc(player(x.pid))}<div class="who">${link(x.pid)}<small>${icoHTML(x.a.icon)} ${esc(x.a.name)}${manage ? '' : `: ${esc(x.a.what)}, picked by the organiser`}</small></div></li>`).join('')}</ul>` : '');
  if (canManage(m)) {
    if (state.matchAwardsMissing) {
      return isAdmin() ? '<section class="card"><h2>🏅 Game awards</h2><p class="small-text warn-note" style="margin:0">Game awards need a quick database update: run <b>supabase/migration_release_2_2.sql</b>, then <b>migration_release_2_5.sql</b>, in the Supabase SQL editor.</p></section>' : '';
    }
    const st = (ui.gaw[m.id] ||= { award: 'screamer', pick: null });
    const a = GAME_AWARDS.find((x) => x.key === st.award) || GAME_AWARDS[0];
    const cur = gaOf(m.id, a.key), pick = st.pick || cur;
    return `<section class="card screamer game-awards"><h2>🏅 Game awards</h2>
      <p class="muted small-text">Optional: Pick an award and assign to a player. Only award if the criteria are met.</p>
      ${list(true)}
      <div class="ga-tabs" role="group" aria-label="Which award">${GAME_AWARDS.map((x) =>
        `<button type="button" data-act="gaw-award" data-m="${m.id}" data-k="${x.key}" aria-pressed="${x.key === a.key}">${icoHTML(x.icon)} ${esc(x.name)}${gaOf(m.id, x.key) ? ' ✓' : ''}</button>`).join('')}</div>
      <p class="muted small-text" style="margin:12px 0 8px">${cur ? `<b>${esc(pname(cur))}</b> has the ${esc(a.name)}. Pick someone else to change it, or remove it.` : `Who scored ${esc(a.what)}?`}</p>
      <div class="vote-list">${roster.map((r) => {
        const p = player(r.player_id);
        return `<button data-act="screamer-pick" data-m="${m.id}" data-pid="${r.player_id}" aria-pressed="${pick === r.player_id}">${disc(p)}<span>${esc(p?.name)}</span></button>`;
      }).join('')}</div>
      <div class="btn-row" style="margin:12px 0 0"><button class="btn" data-act="screamer-save" data-m="${m.id}" ${pick && pick !== cur ? '' : 'disabled'}>${cur ? `Change the ${esc(a.name)}` : `Give the ${icoHTML(a.icon)} ${esc(a.name)}`}</button>${cur ? `<button class="btn ghost" data-act="screamer-remove" data-m="${m.id}">Remove</button>` : ''}</div></section>`;
  }
  if (!given.length) return '';
  return `<section class="card game-awards"><h2>🏅 Game awards</h2>${list(false)}</section>`;
}

function motmSection(m, roster, mine, progress) {
  const admin = canManage(m);
  let body = '';
  if (m.motm_closed) {
    const res = state.motm.filter((r) => r.match_id === m.id).sort((a, b) => b.votes - a.votes);
    const top = res[0]?.votes || 1;
    body = res.length
      ? `<ul class="plist">${res.map((r) => {
          const p = player(r.player_id);
          return `<li>${disc(p)}<div class="who">${esc(p?.name)}${r.is_winner ? '<small>Man of the match</small>' : ''}
            <div class="result-bar"><i style="width:${Math.round((r.votes / top) * 100)}%"></i></div></div>
            <span class="goalsval">${r.votes}</span></li>`;
        }).join('')}</ul>`
      : '<p class="muted">Voting closed with no votes.</p>';
    body = `<p class="muted small-text">Voting is closed. Votes are anonymous.</p>` + body;
    if (admin) body += `<button class="btn ghost block" style="margin-top:12px" data-act="toggle-vote" data-m="${m.id}" data-closed="0">Reopen voting</button>`;
  } else {
    const prog = progress ? `<p class="muted small-text">${progress.voted} of ${progress.eligible} players have voted. Results appear when everyone has voted or an organiser closes voting.</p>` : '';
    if (mine && state.ballots.has(m.id)) {
      body = `<p>Your vote is in. Nobody can see who you picked.</p>${prog}`;
    } else if (mine) {
      const others = roster.filter((r) => r.player_id !== mine.player_id);
      const pick = ui.choice[m.id];
      body = `<p class="muted small-text">Pick one player. Your vote is anonymous and can't be changed.</p>
        <div class="vote-list">${others.map((r) => {
          const p = player(r.player_id);
          return `<button data-act="pick" data-m="${m.id}" data-pid="${r.player_id}" aria-pressed="${pick === r.player_id}">${disc(p)}<span>${esc(p?.name)}</span></button>`;
        }).join('')}</div>
        <button class="btn block" data-act="cast-vote" data-m="${m.id}" ${pick ? '' : 'disabled'}>Cast vote</button>${prog}`;
    } else {
      body = `<p class="muted">Only players who took part can vote.</p>${prog}`;
    }
    if (admin) body += `<button class="btn ghost block" style="margin-top:12px" data-act="toggle-vote" data-m="${m.id}" data-closed="1">Close voting and reveal</button>`;
  }
  return `<section class="card"><h2>Man of the match</h2>${body}</section>`;
}

/* ------------------------------------------------------------ view: new game */
// Name + colour pickers for the two teams. ctx = 'draft' (new game) or a match id (editing a saved game).
function teamStyleCard(ctx, st, matchId = null) {
  const teams = savedTeams();
  const custom = (t, title) => `<input type="text" id="tn-${ctx}-${t}" maxlength="24" autocomplete="off" placeholder="${esc(pal(st[t].colour).label)}" value="${esc(st[t].name)}" data-teamname="${t}" data-ctx="${ctx}"${teams.length ? ` aria-label="Name for ${title}"` : ''}>
      <div class="swatches" role="group" aria-label="Colour for ${title}">${Object.entries(PALETTE).map(([k, p]) =>
        `<button type="button" class="sw tc-${k}" data-act="team-colour" data-ctx="${ctx}" data-team="${t}" data-c="${k}" aria-label="${p.label}" aria-pressed="${st[t].colour === k}"><span aria-hidden="true">✓</span></button>`).join('')}</div>`;
  const pick = (t, title) => `<div class="team-pick" role="group" aria-label="${title}">${teams.map((x) =>
      `<button type="button" class="tp${st[t].team === x.id ? ' on' : ''}" data-act="pick-team" data-ctx="${ctx}" data-team="${t}" data-id="${x.id}" aria-pressed="${st[t].team === x.id}">${badgeSVG(x.badge, 28) || `<i class="tdot tc-${x.colour}"></i>`}<span>${esc(x.name)}</span></button>`).join('')}
      <button type="button" class="tp${st[t].team ? '' : ' on'}" data-act="pick-team" data-ctx="${ctx}" data-team="${t}" data-id="" aria-pressed="${!st[t].team}"><span>Other</span></button></div>`;
  const row = (t, title) => `<div class="team-style tc-${st[t].colour}">
      <div class="ts-head"><i class="tdot"></i><label${teams.length ? '' : ` for="tn-${ctx}-${t}"`}>${title}</label></div>
      ${teams.length ? pick(t, title) : ''}${!teams.length || !st[t].team ? custom(t, title) : ''}
    </div>`;
  return `<section class="card"><h2>${teams.length ? 'Teams' : 'Team names &amp; colours'}</h2>
    <p class="muted small-text">${teams.length ? 'Pick from your saved teams, or <b>Other</b> for a one-off name and colour. They never affect scores or stats.' : 'Just for fun. Leave a name blank to use the colour. Names and colours never affect scores or stats.'}</p>
    ${row('A', 'Team 1 (top of the pitch)')}${row('B', 'Team 2 (bottom)')}
    ${matchId ? `<button class="btn block" style="margin-top:12px" data-act="save-team-style" data-m="${matchId}">${teams.length ? 'Save teams' : 'Save names &amp; colours'}</button>` : ''}
  </section>`;
}

// Admin → Teams: the sides the group plays as. Each has a name, a colour (the player circles) and a badge:
// one of the club crests, or one built here from a shape, colours, a pattern and letters or an emoji.
function badgeEditor(b) {
  const sw = (k, cur) => `<div class="swatches">${BADGE_COLOURS.map((c) => `<button type="button" class="sw tc-${c}" data-act="bdg-set" data-k="${k}" data-v="${c}" aria-label="${PALETTE[c].label}" aria-pressed="${cur === c}"><span aria-hidden="true">✓</span></button>`).join('')}</div>`;
  return `<div class="badge-ed">
    <div class="be-row"><b>Shape</b><div class="be-opts">${Object.entries(BADGE_SHAPES).map(([k, [label]]) =>
      `<button type="button" class="be-opt${b.s === k ? ' on' : ''}" data-act="bdg-set" data-k="s" data-v="${k}" aria-label="${label}" aria-pressed="${b.s === k}">${badgeSVG({ ...b, s: k, t: '', e: '' }, 36)}</button>`).join('')}</div></div>
    <div class="be-row"><b>Pattern</b><div class="be-opts">${Object.entries(BADGE_PATTERNS).map(([k, label]) =>
      `<button type="button" class="be-opt${b.p === k ? ' on' : ''}" data-act="bdg-set" data-k="p" data-v="${k}" aria-label="${label}" aria-pressed="${b.p === k}">${badgeSVG({ ...b, p: k, c2: b.c2 || otherColour(b.c), t: '', e: '' }, 36)}</button>`).join('')}</div></div>
    ${b.p !== 'plain' ? `<div class="be-row"><b>Second colour</b>${sw('c2', b.c2)}</div>` : ''}
    <div class="be-row"><b>On the badge</b><div class="seg two"><button type="button" class="${b.e ? '' : 'on'}" data-act="bdg-set" data-k="mode" data-v="t" aria-pressed="${!b.e}">Letters</button><button type="button" class="${b.e ? 'on' : ''}" data-act="bdg-set" data-k="mode" data-v="e" aria-pressed="${!!b.e}">Emoji</button></div>
      ${b.e ? `<div class="be-opts be-emoji">${BADGE_EMOJI.map((e) => `<button type="button" class="be-opt${b.e === e ? ' on' : ''}" data-act="bdg-set" data-k="e" data-v="${e}" aria-pressed="${b.e === e}">${e}</button>`).join('')}</div>`
        : `<input type="text" class="be-text" maxlength="3" value="${esc(b.t)}" data-bdg-text="team" placeholder="Up to 3 letters" aria-label="Letters on the badge, up to 3" autocomplete="off" autocapitalize="characters">`}</div>
  </div>`;
}
const teamPreview = (ed) => badgeSVG(ed.img ? { img: ed.img } : { ...ed.badge, c: ed.colour }, 68) || `<i class="tdot tc-${ed.colour}"></i>`;
function teamsFold() {
  if (state.teamsMissing) {
    return fold('teams', 'Teams', 'Needs a database update', '<p class="small-text warn-note" style="margin:0">Saved teams need a quick database update: run <b>supabase/migration_release_2_4.sql</b> in the Supabase SQL editor.</p>');
  }
  const teams = savedTeams(), ed = ui.bdg.team;
  const editor = ed ? `<div class="team-ed"><h3>${ed.id ? 'Edit team' : 'New team'}</h3>
      <div class="te-top"><span id="team-prev">${teamPreview(ed)}</span><label class="field" style="flex:1;margin:0"><span>Name</span><input type="text" id="team-name" maxlength="24" value="${esc(ed.name)}" data-team-name autocomplete="off" placeholder="e.g. Bibs"></label></div>
      <div class="be-row"><b>Colour</b><p class="muted small-text" style="margin:0 0 8px">The player circles on the pitch.</p><div class="swatches">${BADGE_COLOURS.map((c) => `<button type="button" class="sw tc-${c}" data-act="bdg-set" data-k="colour" data-v="${c}" aria-label="${PALETTE[c].label}" aria-pressed="${ed.colour === c}"><span aria-hidden="true">✓</span></button>`).join('')}</div></div>
      <div class="be-row"><b>Badge</b><div class="be-opts">${Object.entries(IMG_BADGES).map(([k, v]) =>
        `<button type="button" class="be-opt crest${ed.img === k ? ' on' : ''}" data-act="bdg-set" data-k="img" data-v="${k}" aria-label="${esc(v.label)}" aria-pressed="${ed.img === k}">${badgeSVG({ img: k }, 38)}</button>`).join('')}
        <button type="button" class="be-opt make${ed.img ? '' : ' on'}" data-act="bdg-set" data-k="img" data-v="" aria-pressed="${!ed.img}">Make one</button></div></div>
      ${ed.img ? '' : badgeEditor({ ...ed.badge, c: ed.colour })}
      <div class="btn-row" style="margin:14px 0 0"><button class="btn" data-act="team-save">Save team</button><button class="btn ghost" data-act="team-cancel">Cancel</button>${ed.id ? `<button class="btn danger small" data-act="team-delete" data-id="${ed.id}">Delete</button>` : ''}</div></div>` : '';
  return fold('teams', 'Teams', esc(teams.length ? plural(teams.length, 'team') : 'None saved'), `<p class="muted small-text">The sides you usually play as. Organisers pick them on New game instead of typing names, and each badge shows on the pitch and the shared picture. Games already saved keep the team they had.</p>
    ${teams.length ? `<ul class="plist team-list">${teams.map((t) => `<li>${badgeSVG(t.badge, 40) || `<i class="tdot tc-${t.colour}"></i>`}<div class="who">${esc(t.name)}<small>${pal(t.colour).label}</small></div><div class="acts"><button class="btn ghost small" data-act="team-edit" data-id="${t.id}">Edit</button></div></li>`).join('')}</ul>` : ''}
    ${ed ? editor : teams.length < 12 ? '<button class="btn ghost" data-act="team-edit" data-id="" style="margin-top:8px">Add a team</button>' : '<p class="muted small-text">That\'s the most teams you can save (12).</p>'}`, !!ed);
}

/* ------------------------------------------------------------ balanced teams */
// Strengths come from finished games (who played on which side, and the final score). They're only used to pick
// fair teams, on the organiser's phone, and are never shown or saved for anyone.
const BAL_MIN_GAMES = 4;
const scoredGames = () => state.matches.filter((m) => m.status === 'completed' && m.score_a != null && m.score_b != null);
function groupStrengths() {
  const by = new Map(scoredGames().map((m) => [m.id, { A: [], B: [], scoreA: m.score_a, scoreB: m.score_b, date: m.played_on }]));
  for (const r of state.mp) by.get(r.match_id)?.[r.team]?.push(r.player_id);
  return playerStrengths([...by.values()], today());
}
// Admin → Features switch (balanced_teams). While it's off the draw is random, as before, and only admins see the
// card (to try it, with Random picked). Once it's on, organisers see it and Balanced is picked unless they tap Random.
const canBalance = () => canSee('balanced_teams') && scoredGames().length >= BAL_MIN_GAMES;
const drawMode = () => (canBalance() ? (ui.drawMode || (featureLive('balanced_teams') ? 'balanced' : 'random')) : 'random');
function drawModeCard() {
  if (!canSee('balanced_teams')) return '';
  const mode = drawMode(), ok = canBalance(), n = scoredGames().length;
  const note = !ok ? `Balanced teams need ${plural(BAL_MIN_GAMES, 'game')} with a final score, and there ${n === 1 ? 'is' : 'are'} ${n} so far. Until then the draw is random.`
    : mode === 'balanced' ? "Teams are evened out using past results, allowing for who people played with. New players and guests count as average. Nobody's own score is shown."
    : 'Pure luck: anyone can end up with anyone.';
  return `<section class="card">${previewNote('balanced_teams')}<h2>How to pick teams</h2>
    <div class="seg two" style="margin:4px 0 10px" role="group" aria-label="How to pick teams">
      <button class="${mode === 'balanced' ? 'on' : ''}" data-act="draw-mode" data-v="balanced" aria-pressed="${mode === 'balanced'}" ${ok ? '' : 'disabled'}>Balanced<small>fair on past results</small></button>
      <button class="${mode === 'random' ? 'on' : ''}" data-act="draw-mode" data-v="random" aria-pressed="${mode === 'random'}">Random<small>pure luck</small></button>
    </div>
    <p class="muted small-text" style="margin:0">${note}</p></section>`;
}
const balanceLine = (d) => (d.balance == null ? '' : `<p class="balance-line"><span>Balance</span> <b>${Math.round(d.balance * 100)}%</b> / <b>${100 - Math.round(d.balance * 100)}%</b><small>Each team's chance of winning, from past results.</small></p>`);

function viewNew() {
  const d = ui.draft;
  const need = d.format * 2;
  const active = state.players.filter((p) => p.active);
  const count = d.selected.size;
  const diff = need - count;
  const hint = diff > 0 ? `Pick ${plural(diff, 'more player')}.` : diff < 0 ? `Too many: remove ${plural(-diff, 'player')}.` : 'Ready to draw.';
  const teams = d.teams ? pitchHTML(d.teams.A, d.teams.B, { animate: d.animate, style: ui.style.draft }) : '';
  const picked = state.players.filter((p) => d.selected.has(p.id));
  const rules = [...d.rules.together.map((g, i) => ['together', i, g]), ...d.rules.apart.map((g, i) => ['apart', i, g])];
  const pickOk = d.ruleType === 'together' ? d.rulePick.size >= 2 : d.rulePick.size === 2;
  const rulesCard = count >= 2 ? `<section class="card"><h2>Draw rules</h2>
    <p class="muted small-text">Optional. Keep a guest with whoever invited them, or split two players who'd be too strong together. ${drawMode() === 'balanced' ? 'The teams are still balanced around them.' : 'The rest is still random.'} ${{ everyone: 'Everyone will see them on the game page.', organisers: 'Only organisers and admins will see them on the game page.', nobody: 'They won\'t be shown on the game page.' }[rulesVis()]}</p>
    ${rules.length ? `<ul class="rules">${rules.map(([t, i, g]) => `<li><span>${esc(ruleText(t, g))}</span><button class="btn ghost small" data-act="remove-rule" data-type="${t}" data-i="${i}" aria-label="Remove rule: ${esc(ruleText(t, g))}">Remove</button></li>`).join('')}</ul>` : ''}
    <div class="seg two" style="margin:14px 0 10px">
      <button class="${d.ruleType === 'together' ? 'on' : ''}" data-act="rule-type" data-v="together" aria-pressed="${d.ruleType === 'together'}">Play together<small>same team</small></button>
      <button class="${d.ruleType === 'apart' ? 'on' : ''}" data-act="rule-type" data-v="apart" aria-pressed="${d.ruleType === 'apart'}">Play apart<small>opposite teams</small></button>
    </div>
    <p class="muted small-text" id="rule-hint" style="margin-bottom:8px">${d.ruleType === 'together' ? `Tap two or more players${d.rulePick.size ? ` (${d.rulePick.size} picked)` : ''}.` : `Tap exactly two players${d.rulePick.size ? ` (${d.rulePick.size} picked)` : ''}.`}</p>
    <div class="chips">${picked.map((p) => `<label class="chip"><input type="checkbox" data-rulepick="${p.id}" ${d.rulePick.has(p.id) ? 'checked' : ''}><span>${disc(p)}${esc(p.name)}</span></label>`).join('')}</div>
    <button class="btn ghost block" style="margin-top:12px" data-act="add-rule" ${pickOk ? '' : 'disabled'}>Add rule</button>
  </section>` : '';
  return `<h1>New game</h1>
  <section class="card">
    <label class="field"><span>Date</span><input type="date" id="draft-date" value="${esc(d.date)}"></label>
    <div class="field"><span class="lbl">Format</span><div class="seg">
      ${[5, 6, 7, 8].map((n) => `<button class="${n === d.format ? 'on' : ''}" data-act="fmt" data-v="${n}" aria-pressed="${n === d.format}">${n}-a-side<small>${n * 2} players</small></button>`).join('')}
    </div></div>
  </section>
  <section class="card">
    <div class="rowhead"><h2>Who's playing?</h2><span class="count ${count === need ? 'ok' : count > need ? 'over' : ''}" aria-live="polite">${count} of ${need}</span></div>
    ${active.length ? `<div class="chips">${active.map((p) => `<label class="chip"><input type="checkbox" data-pick="${p.id}" ${d.selected.has(p.id) ? 'checked' : ''}><span>${disc(p)}${esc(p.name)}</span></label>`).join('')}</div>`
      : '<p class="muted">No active players yet. Approve friends in Admin, or add a guest below.</p>'}
    <p class="muted small-text" id="pick-hint" style="margin:12px 0 0">${hint}</p>
    <div class="inline-add"><input type="text" id="new-guest" maxlength="40" placeholder="Guest's name" autocomplete="off" aria-label="Guest's name"><button class="btn ghost" data-act="add-guest-inline">Add guest</button></div>
  </section>
  <div id="rules-wrap">${rulesCard}</div>
  ${drawModeCard()}
  ${teamStyleCard('draft', ui.style.draft)}
  <div id="draw-wrap">${d.teams ? '' : `<button class="btn block" data-act="draw" ${count === need ? '' : 'disabled'}>Draw teams</button>`}
  ${d.teams ? `<div id="drawn" style="margin-top:6px">${teams}${balanceLine(d)}
    <div class="btn-row"><button class="btn ghost" data-act="draw">Shuffle again</button><button class="btn" data-act="save-match">Save game</button></div>
    <p class="muted small-text" style="text-align:center;margin-top:12px">Not happy? Shuffle again as many times as you like${d.balance != null ? ': every shuffle is another fair split' : ''}. Nothing is recorded until you tap Save game. Your draw rules stay in place.<br>The player at the back is just the first one drawn, so swap keepers between yourselves if needed.</p></div>` : ''}</div>`;
}

/* --------------------------------------------------------------- view: stats */
const COLS = [
  ['name', 'Player', 'Player'], ['games', 'GP', 'Games played'], ['wins', 'W', 'Wins'], ['draws', 'D', 'Draws'], ['losses', 'L', 'Losses'],
  ['goals_for', 'GF', 'Team goals for'], ['goals_against', 'GA', 'Team goals against'],
  ['gfpg', 'GF/g', 'Team goals for per game'], ['gapg', 'GA/g', 'Team goals against per game'],
  ['personal_goals', 'Goals', 'Your own goals'], ['gpg', 'Goals/g', 'Your own goals per game'], ['motm', 'MOTM', 'Man of the match awards'],
];
function viewStats() {
  const picker = yearPicker();
  const y = ui.year;
  const base = state.stats.filter((r) => r.season === y);
  if (!base.length) {
    return `<h1>Stats</h1>${picker}<div class="card empty"><h2>No results in ${y} yet</h2>
      <p>${y === curYear() ? `Stats appear once the first game of ${y} has a final score.` : 'No completed games were recorded this year.'}</p></div>`;
  }
  // this season only: players who haven't played yet this year show as zeros
  const have = new Set(base.map((r) => r.player_id));
  const zero = (p) => ({ player_id: p.id, name: p.name, avatar_url: p.avatar_url, active: true, season: y, games: 0, goals_for: 0, goals_against: 0, wins: 0, draws: 0, losses: 0, personal_goals: 0, motm: 0 });
  const extra = y === curYear() ? state.players.filter((p) => p.active && !have.has(p.id)).map(zero) : [];
  const rows = [...base, ...extra].map((s) => ({
    ...s,
    gfpg: s.games ? s.goals_for / s.games : 0,
    gapg: s.games ? s.goals_against / s.games : 0,
    gpg: s.games ? s.personal_goals / s.games : 0,
  }));
  const { key, dir } = ui.sort;
  rows.sort((a, b) => key === 'name' ? a.name.localeCompare(b.name) * -dir : (b[key] - a[key]) * -dir || b.wins - a.wins || a.name.localeCompare(b.name));
  const avg = (v) => v.toFixed(1);
  const cards = canSee('player_cards');
  return `<div class="rowhead"><h1>Stats</h1>${canSee('awards') ? '<a class="btn ghost small" href="#/awards">🏆 Awards</a>' : ''}</div>${picker}<div class="card"><div class="tablewrap"><table class="stats">
    <thead><tr>${COLS.map(([k, l, full]) => `<th scope="col"><button data-act="sort" data-k="${k}" aria-pressed="${k === key}" title="${full}" aria-label="Sort by ${full}">${l}</button></th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td>${cards ? `<a class="nm-cell" href="#/player/${r.player_id}">` : '<div class="nm-cell">'}${disc(r)}<span>${esc(r.name)}</span>${cards ? '</a>' : '</div>'}</td>
      <td>${r.games}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td>${r.goals_for}</td><td>${r.goals_against}</td><td>${avg(r.gfpg)}</td><td>${avg(r.gapg)}</td>
      <td class="k">${r.personal_goals}</td><td>${avg(r.gpg)}</td><td class="k">${r.motm}</td></tr>`).join('')}</tbody>
  </table></div>
  <p class="legend"><b>GF / GA</b> are goals your team scored and conceded in the games you played. <b>Goals</b> are the ones you scored yourself. Tap a heading to sort${cards ? ', or a name for their player card' : ''}.</p></div>
  ${seasonPicCard(y)}`;
}

/* ------------------------------------------------- player cards & awards (all worked out from saved games) */
const SETTLE_GAMES = 5; // a card "settles" once a player has this many games in the season
const fmtShort = (d) => dateObj(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
// One player's view of every finished game they played (newest first). year = null for all time.
function playerGames(pid, year = null) {
  return state.mp.filter((r) => r.player_id === pid).map((r) => {
    const m = state.matches.find((x) => x.id === r.match_id);
    if (!m || m.status !== 'completed' || (year && matchYear(m) !== year)) return null;
    const f = r.team === 'A' ? m.score_a : m.score_b, a = r.team === 'A' ? m.score_b : m.score_a;
    return { m, r, f, a, res: f > a ? 'W' : f < a ? 'L' : 'D', goals: r.goals_recorded ? r.goals : 0,
      motm: state.motm.some((x) => x.match_id === m.id && x.player_id === pid && x.is_winner),
      screamer: screamerOf(m.id) === pid,
      ga: awardsFor(m.id, pid).map((a) => a.key),
      og: ogBy(m.id, pid),
      votes: state.motm.find((x) => x.match_id === m.id && x.player_id === pid)?.votes || 0 };
  }).filter(Boolean).sort((x, y) => (y.m.played_on > x.m.played_on ? 1 : y.m.played_on < x.m.played_on ? -1 : 0));
}
function playerSummary(pid, year = null) {
  const g = playerGames(pid, year);
  const s = { pid, games: g.length, w: 0, d: 0, l: 0, goals: 0, gf: 0, ga: 0, motm: 0, votes: 0, unbeaten: 0, clean: 0, screamers: 0, bicycles: 0, headers: 0, ownGoals: 0 };
  g.forEach((x) => { s[x.res.toLowerCase()]++; s.goals += x.goals; s.gf += x.f; s.ga += x.a; s.motm += x.motm ? 1 : 0; s.votes += x.votes; s.clean += x.a === 0 ? 1 : 0; s.screamers += x.screamer ? 1 : 0; s.bicycles += x.ga.includes('bicycle') ? 1 : 0; s.headers += x.ga.includes('header') ? 1 : 0; s.ownGoals += x.og; });
  for (const x of g) { if (x.res === 'L') break; s.unbeaten++; }
  // Once a season is over, On Fire looks at the longest unbeaten run of the season, not the run at the end (Release 2.7)
  if (year && seasonOver(year)) { let run = 0, best = 0; for (const x of [...g].reverse()) { run = x.res === 'L' ? 0 : run + 1; best = Math.max(best, run); } s.unbeaten = best; }
  s.winPct = s.games ? Math.round((s.w / s.games) * 100) : 0;
  s.gpg = s.games ? s.goals / s.games : 0;
  s.gfpg = s.games ? s.gf / s.games : 0;
  s.gapg = s.games ? s.ga / s.games : 0;
  s.gd = s.gf - s.ga;
  s.form = g.slice(0, 5).map((x) => x.res);
  return s;
}
// Best teammate (highest win % together) and nemesis (opponent you do worst against); at least 3 games each.
function partnerships(pid, year) {
  const withP = {}, vsP = {};
  playerGames(pid, year).forEach((x) => {
    rosterOf(x.m.id).forEach((o) => {
      if (o.player_id === pid) return;
      const bag = o.team === x.r.team ? withP : vsP;
      const t = bag[o.player_id] ||= { pid: o.player_id, n: 0, w: 0, l: 0 };
      t.n++; if (x.res === 'W') t.w++; if (x.res === 'L') t.l++;
    });
  });
  const ok = (t) => t.n >= 3;
  const best = Object.values(withP).filter(ok).sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n)[0] || null;
  const nemesis = Object.values(vsP).filter(ok).sort((a, b) => a.w / a.n - b.w / b.n || b.l - a.l)[0] || null;
  return { best, nemesis };
}
// What an award can be worked out from. (The database keeps the same list.)
const MEASURES = {
  goals: { label: 'goals scored', value: (s) => s.goals, fmt: (v) => plural(v, 'goal') },
  goals_per_game: { label: 'goals per game', rate: true, value: (s) => +s.gpg.toFixed(2), fmt: (v) => `${v.toFixed(1)} goals a game` },
  motm: { label: 'man of the match awards', value: (s) => s.motm, fmt: (v) => plural(v, 'award') },
  motm_votes: { label: 'man of the match votes', value: (s) => s.votes, fmt: (v) => plural(v, 'vote') },
  votes_no_win: { label: 'man of the match votes without ever winning it', value: (s) => (s.motm === 0 ? s.votes : null), fmt: (v) => `${plural(v, 'vote')}, no wins` },
  games: { label: 'games played', value: (s) => s.games, fmt: (v) => plural(v, 'game') },
  wins: { label: 'wins', value: (s) => s.w, fmt: (v) => plural(v, 'win') },
  draws: { label: 'draws', value: (s) => s.d, fmt: (v) => plural(v, 'draw') },
  losses: { label: 'defeats', value: (s) => s.l, fmt: (v) => plural(v, 'defeat') },
  win_pct: { label: 'win rate', rate: true, value: (s) => s.winPct, fmt: (v) => `${v}% wins` },
  team_goals_per_game: { label: 'team goals scored per game', rate: true, value: (s) => +s.gfpg.toFixed(2), fmt: (v) => `${v.toFixed(1)} team goals a game` },
  conceded_per_game: { label: 'team goals conceded per game', rate: true, value: (s) => +s.gapg.toFixed(2), fmt: (v) => `${v.toFixed(1)} conceded a game` },
  goal_diff: { label: 'team goal difference', rate: true, value: (s) => s.gd, fmt: (v) => `${v > 0 ? '+' : ''}${v} goal difference` },
  clean_sheets: { label: 'clean sheets (team let in none)', value: (s) => s.clean, fmt: (v) => plural(v, 'clean sheet') },
  unbeaten: { label: 'current unbeaten run', words: ['Longest', 'Shortest'], value: (s) => s.unbeaten, fmt: (v) => `${v} unbeaten` },
  screamers: { label: 'Screamers (the organiser\'s goal of the game)', value: (s) => s.screamers, fmt: (v) => `🚀 ${plural(v, 'Screamer')}` },
  bicycle_kicks: { label: 'Bicycle kicks (picked by the organiser)', value: (s) => s.bicycles, fmt: (v) => `🚲 ${plural(v, 'Bicycle kick')}` },
  headers: { label: 'Headers (picked by the organiser)', value: (s) => s.headers, fmt: (v) => plural(v, 'Header') },
  own_goals: { label: 'Own goals', value: (s) => s.ownGoals, fmt: (v) => plural(v, 'own goal') },
};
// The standard awards (also used before the Release 2 SQL is run, and for "Back to the original").
const STANDARD_AWARDS = [
  { key: 'boot', name: 'Golden Boot', icon: '⚽', description: 'Most goals scored.', measure: 'goals', direction: 'most', min_games: 0, min_value: 1 },
  { key: 'motm', name: 'Star Man', icon: '⭐', description: 'Most man of the match awards.', measure: 'motm', direction: 'most', min_games: 0, min_value: 1 },
  { key: 'bridesmaid', name: 'Always the Bridesmaid', icon: '💐', description: 'Most man of the match votes without ever winning it.', measure: 'votes_no_win', direction: 'most', min_games: 5, min_value: 1 },
  { key: 'ever', name: 'Ever-present', icon: '🗓️', description: 'Most games played.', measure: 'games', direction: 'most', min_games: 0, min_value: 1 },
  { key: 'lucky', name: 'Lucky Charm', icon: '🍀', description: 'Best win rate.', measure: 'win_pct', direction: 'most', min_games: 5, min_value: 1 },
  { key: 'sharp', name: 'Sharpshooter', icon: '🎯', description: 'Most goals per game.', measure: 'goals_per_game', direction: 'most', min_games: 5, min_value: 0.01 },
  { key: 'wall', name: 'The Wall', icon: '🧱', description: 'Fewest goals conceded per game by your team.', measure: 'conceded_per_game', direction: 'fewest', min_games: 5, min_value: null },
  { key: 'run', name: 'On Fire', icon: '🔥', description: 'Longest current unbeaten run (3 games or more).', measure: 'unbeaten', direction: 'most', min_games: 0, min_value: 3 },
  { key: 'screamer', name: 'Screamer', icon: '🚀', description: 'Most screamers: the organiser\'s pick of the goal of the game.', measure: 'screamers', direction: 'most', min_games: 0, min_value: 1 },
  { key: 'bicycle', name: 'Bicycle kick', icon: '🚲', description: 'Most bicycle kick goals, picked by the organiser.', measure: 'bicycle_kicks', direction: 'most', min_games: 0, min_value: 1 },
  { key: 'header', name: 'Header', icon: 'header', description: 'Most headed goals, picked by the organiser.', measure: 'headers', direction: 'most', min_games: 0, min_value: 1 },
].map((a, i) => ({ ...a, id: null, builtin: true, enabled: true, sort: (i + 1) * 10 }));
const awardList = () => state.awards || STANDARD_AWARDS;
const awardRule = (a) => {
  const M = MEASURES[a.measure];
  const words = M?.words || (M?.rate ? ['Highest', 'Lowest'] : ['Most', 'Fewest']);
  const what = M ? `${a.direction === 'fewest' ? words[1] : words[0]} ${M.label}` : 'Unknown';
  return `${what} · ${a.min_games ? `needs ${plural(a.min_games, 'game')}` : 'any number of games'}`;
};
// Award winners for a season (ties share the award). If nobody has played the minimum games yet,
// the leader so far is shown as provisional.
function awardResults(year) {
  const sums = state.players.map((p) => playerSummary(p.id, year)).filter((x) => x.games);
  return awardList().filter((a) => a.enabled && MEASURES[a.measure]).map((a) => {
    const M = MEASURES[a.measure];
    const pick = (pool) => {
      const vals = pool.map((x) => ({ x, v: M.value(x) })).filter((t) => t.v != null && (a.direction === 'fewest' || (a.min_value != null ? t.v >= a.min_value : t.v > 0)));
      if (!vals.length) return null;
      const best = a.direction === 'fewest' ? Math.min(...vals.map((t) => t.v)) : Math.max(...vals.map((t) => t.v));
      return { holders: vals.filter((t) => t.v === best).map((t) => t.x.pid), value: best };
    };
    const won = pick(sums.filter((x) => x.games >= (a.min_games || 0)));
    if (won) return { a, ...won, provisional: false };
    const early = a.min_games ? pick(sums) : null;
    return early ? { a, ...early, provisional: true } : { a, holders: [], value: null, provisional: false };
  });
}
const resPill = (r) => `<span class="res res-${r}" aria-label="${{ W: 'Won', D: 'Drew', L: 'Lost' }[r]}">${r}</span>`;
const ballsInline = (n) => (n <= 2 ? '⚽'.repeat(n) : `⚽×${n}`);
const earlyNote = (n, who) => (n >= SETTLE_GAMES ? '' : `<p class="early-note"><span><b>Early form:</b> based on ${plural(n, 'game')}${who ? ` for ${esc(who)}` : ''} this season. Cards settle after ${SETTLE_GAMES} games.</span>
  <span class="settle" aria-label="${n} of ${SETTLE_GAMES} games"><i style="--p:${Math.min(n, SETTLE_GAMES) / SETTLE_GAMES}" aria-hidden="true"></i>${n} of ${SETTLE_GAMES}</span></p>`);

// A game award on a player card: how many this season (nothing at 0, 🚀 at 1, 🚀 x2 and so on), one chip per award.
// Unlike award chips it shows for everyone who has one, not just the leader; the leader's has a gold edge.
function rocketChip(n, lead, a = GAME_AWARDS[0]) {
  if (!n) return '';
  const label = `${plural(n, a.name)} this season${lead ? ', the most in the group' : ''}`;
  const inner = `${icoHTML(a.icon)}${n > 1 ? `<b>x${n}</b>` : ''}`;
  return canSee('awards')
    ? `<a class="award-chip rocket${lead ? ' lead' : ''}" href="#/awards" title="${label}" aria-label="${label}">${inner}</a>`
    : `<span class="award-chip rocket${lead ? ' lead' : ''}" title="${label}" aria-label="${label}">${inner}</span>`;
}

function viewPlayer(pid) {
  const p = player(pid);
  if (!p) return '<a class="back" href="#/stats">← Stats</a><div class="card empty"><h2>Player not found</h2></div>';
  const y = ui.year;
  const s = playerSummary(pid, y), all = playerSummary(pid, null);
  const isMe = myPlayer()?.id === pid;
  const allHeld = canSee('awards') ? awardResults(y).filter((x) => x.holders.includes(pid)) : [];
  const held = allHeld.filter((x) => !GAME_AWARDS.some((g) => g.key === x.a.key)); // the counted chips cover the game awards
  const leads = new Set(allHeld.map((x) => x.a.key));
  const { best, nemesis } = partnerships(pid, y);
  const games = playerGames(pid, y);
  const tile = (v, l) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`;
  const pairLine = (x, label, good) => x
    ? `<li>${disc(player(x.pid))}<div class="who">${esc(pname(x.pid))}<small>${label}: ${good ? `won ${x.w} of ${x.n} together` : `lost ${x.l} of ${x.n} against`}</small></div></li>`
    : `<li><div class="who muted">${label}<small>Needs 3 games ${good ? 'together' : 'against the same player'}.</small></div></li>`;
  return `<a class="back" href="#/stats">← Stats</a>${previewNote('player_cards')}
  <div class="prof-head">${disc(p)}<div><h1>${esc(p.name)}</h1>
    <p class="muted" style="margin:0">${isMe ? 'You' : p.profile_id ? 'Member' : 'Guest'} · ${plural(all.games, 'game')} all time</p></div></div>
  ${held.length || GAME_AWARDS.some((a) => s[a.stat]) ? `<div class="award-chips">${GAME_AWARDS.map((a) => rocketChip(s[a.stat], leads.has(a.key), a)).join('')}${held.map((x) => `<a class="award-chip" href="#/awards">${icoHTML(x.a.icon)} ${esc(x.a.name)}${x.provisional ? ' (provisional)' : ''}</a>`).join('')}</div>` : ''}
  ${yearPicker()}
  ${s.games ? `${earlyNote(s.games)}<section class="card"><div class="tiles">
      ${tile(s.games, 'Games')}${tile(`${s.w}-${s.d}-${s.l}`, 'W-D-L')}${tile(`${s.winPct}%`, 'Win rate')}
      ${tile(s.goals, 'Goals')}${tile(s.motm, 'MOTM')}${tile(`${s.gpg.toFixed(1)}`, 'Goals a game')}</div>
      <div class="form-row"><span class="muted small-text">Form</span>${s.form.map(resPill).join('')}<span class="muted small-text">latest first</span></div>
      <p class="muted small-text" style="margin:10px 0 0">Team goals for/against: ${s.gf} / ${s.ga} (${s.gfpg.toFixed(1)} / ${s.gapg.toFixed(1)} a game). Man of the match votes received: ${s.votes}.${s.ownGoals ? ` Own goals: ${s.ownGoals}.` : ''}</p></section>
    <section class="card"><h2>Partnerships</h2><ul class="plist">${pairLine(best, 'Best teammate', true)}${pairLine(nemesis, 'Nemesis', false)}</ul></section>
    <section class="card"><h2>Games in ${y}</h2><ul class="plist games-list">${games.map((x) => {
      const st = matchStyle(x.m);
      return `<li><a class="game-link" href="#/match/${x.m.id}">${resPill(x.res)}<div class="who">${esc(fmtShort(x.m.played_on))} · ${x.f}–${x.a}
        <small>${esc(tName(st, x.r.team))} · ${x.m.format}-a-side</small></div>
        <span class="gx">${x.goals ? ballsInline(x.goals) : ''}${x.og ? `<span class="og-tag" aria-label="${plural(x.og, 'own goal')}">OG${x.og > 1 ? `×${x.og}` : ''}</span>` : ''}${x.motm ? '<span class="star" aria-label="Man of the match">★</span>' : ''}${x.ga.map((k) => GAME_AWARDS.find((a) => a.key === k)).map((a) => `<span class="rk" aria-label="${a.name}">${icoHTML(a.icon)}</span>`).join('')}</span></a></li>`;
    }).join('')}</ul></section>`
    : `<div class="card empty"><h2>No games in ${y}</h2><p>${esc(p.name)} hasn't played a finished game this season.</p></div>`}`;
}

function holderList(ids) {
  const cards = canSee('player_cards');
  const shown = ids.slice(0, 4), more = ids.length - shown.length;
  return `<ul class="holders">${shown.map((pid) => `<li>${cards ? `<a href="#/player/${pid}">` : '<span class="holder">'}${disc(player(pid))}<span>${esc(pname(pid))}</span>${cards ? '</a>' : '</span>'}</li>`).join('')}${more > 0 ? `<li><span class="holder more">+${more} more</span></li>` : ''}</ul>`;
}
function viewAwards() {
  const y = ui.year;
  const rows = awardResults(y);
  return `<a class="back" href="#/stats">← Stats</a>${previewNote('awards')}
  <h1>Awards</h1>${canSee('season_picture') || isAdmin() ? `<div class="btn-row award-actions">${canSee('season_picture') ? '<button class="btn ghost small" data-act="season-pic">📸 Season picture</button>' : ''}${isAdmin() ? '<a class="btn ghost small" href="#/awards/edit">Edit awards</a>' : ''}</div>` : ''}${yearPicker()}
  <p class="muted small-text" style="margin:-6px 0 14px">${seasonOver(y) ? `<b>Final awards</b> for the ${y} season.` : `Worked out from every finished game in ${y}.`} Ties share the award.${canSee('player_cards') ? ' Tap a name for their player card.' : ''}</p>
  ${rows.length ? `<div class="awards">${rows.map(({ a, holders, value, provisional }) => `<section class="card award">
    <div class="award-icon" aria-hidden="true">${icoHTML(a.icon)}</div>
    <div class="award-body"><h2>${esc(a.name)}${provisional ? '<span class="prov">Provisional</span>' : ''}</h2>
      <p class="muted small-text">${esc(a.measure === 'unbeaten' && seasonOver(y) ? `${a.description.replace(/current /i, '')} The season is over, so this is the longest unbeaten run of the season.` : a.description)}${a.min_games ? ` Needs ${plural(a.min_games, 'game')}.` : ''}</p>
      ${holders.length ? `${holderList(holders)}<p class="award-val">${esc(MEASURES[a.measure].fmt(value))}</p>
        ${provisional ? `<p class="muted small-text" style="margin-top:4px">Nobody has ${plural(a.min_games, 'game')} yet, so this is the leader so far.</p>` : ''}`
      : `<p class="award-none">${seasonOver(y) ? 'Not won this season.' : 'Not won yet this season.'}</p>`}</div></section>`).join('')}</div>`
    : `<div class="card empty"><h2>No awards switched on</h2><p>${isAdmin() ? 'Switch some on in <a href="#/awards/edit">Edit awards</a>.' : 'An admin can switch awards on.'}</p></div>`}`;
}

/* ------------------------------------------------- editing awards (admins) */
const AWARD_ICONS = ['🏆', '🥇', '⚽', '⭐', '👑', '🔥', '🎯', '🧱', '🧤', '🍀', '💐', '🗓️', '🚀', '🚲', 'header', '💪', '🐐', '🥄', '🐢', '⚡'];
function awardForm(a) {
  const d = a || { name: '', icon: '🏆', description: '', measure: 'goals', direction: 'most', min_games: 0 };
  return `<form data-form="award" data-id="${a?.id || ''}" class="award-form">
    <h3>${a ? `Edit ${esc(a.name)}` : 'Your own award'}</h3>
    <span class="lbl">Icon</span>
    <div class="ico-pick" role="group" aria-label="Pick an icon">${AWARD_ICONS.map((e) => `<button type="button" data-act="award-ico" data-e="${e}" aria-pressed="${e === d.icon}" aria-label="Use ${e === 'header' ? 'the Header picture' : e}">${icoHTML(e)}</button>`).join('')}</div>
    <label class="field"><span>Or type your own (any emoji)</span><input type="text" id="aw-icon" maxlength="8" value="${esc(d.icon)}" autocomplete="off"></label>
    <label class="field"><span>Name</span><input type="text" id="aw-name" maxlength="40" value="${esc(d.name)}" placeholder="e.g. Wooden Spoon" autocomplete="off" required></label>
    <label class="field"><span>What it's for (optional)</span><input type="text" id="aw-desc" maxlength="140" value="${esc(d.description)}" placeholder="e.g. Most defeats this season." autocomplete="off"></label>
    <label class="field"><span>Worked out from</span><select id="aw-measure">${Object.entries(MEASURES).map(([k, M]) => `<option value="${k}" ${k === d.measure ? 'selected' : ''}>${esc(M.label[0].toUpperCase() + M.label.slice(1))}</option>`).join('')}</select></label>
    <label class="field"><span>Who wins</span><select id="aw-dir"><option value="most" ${d.direction !== 'fewest' ? 'selected' : ''}>Most / highest</option><option value="fewest" ${d.direction === 'fewest' ? 'selected' : ''}>Fewest / lowest</option></select></label>
    <label class="field"><span>Games needed to qualify</span><input type="number" class="num" id="aw-min" min="0" max="50" inputmode="numeric" value="${d.min_games || 0}"></label>
    <p class="muted small-text" style="margin:-6px 0 12px">Until someone has played that many, the leader so far shows as provisional.</p>
    <div class="btn-row" style="margin:0"><button class="btn" type="submit">Save award</button><button type="button" class="btn ghost" data-act="award-cancel">Cancel</button>
      ${a?.builtin ? `<button type="button" class="btn ghost" data-act="award-restore" data-id="${a.id}">Back to the original</button>` : ''}
      ${a && !a.builtin ? `<button type="button" class="btn danger" data-act="award-delete" data-id="${a.id}">Delete</button>` : ''}</div>
  </form>`;
}
function viewAwardsEdit() {
  const list = awardList();
  const locked = state.awardsMissing;
  return `<a class="back" href="#/awards">← Awards</a><h1>Edit awards</h1>
  <p class="muted small-text" style="margin:-4px 0 14px">These awards are for the games you draw here. Winners are worked out from saved games, so any change shows straight away, past seasons included.</p>
  ${locked ? '<p class="small-text warn-note">Editing awards needs a quick database update: run <b>supabase/migration_release_2.sql</b> in the Supabase SQL editor. Until then the standard awards are used.</p>' : ''}
  <section class="card"><ul class="plist award-list">${list.map((a) => `<li class="wrap"><span class="award-ico" aria-hidden="true">${icoHTML(a.icon)}</span>
      <div class="who">${esc(a.name)}${a.enabled ? '' : ' <span class="badge">Off</span>'}<small>${esc(awardRule(a))}</small></div>
      ${locked ? '' : `<div class="acts"><button class="btn ghost small" data-act="award-edit" data-id="${a.id}">Edit</button>
        <button class="btn ghost small" data-act="award-toggle" data-id="${a.id}" data-v="${a.enabled ? 0 : 1}">${a.enabled ? 'Switch off' : 'Switch on'}</button></div>`}
      ${!locked && ui.awardEdit === a.id ? awardForm(a) : ''}</li>`).join('')}</ul>
    ${locked ? '' : ui.awardEdit === 'new' ? awardForm(null) : '<button class="btn block" data-act="award-new" style="margin-top:12px">Add your own award</button>'}
  </section>`;
}

/* ------------------------------------------------- season picture (award winners, for WhatsApp) */
function seasonPicCard(y) {
  if (!canSee('season_picture')) return '';
  return `<section class="card">${previewNote('season_picture')}<h2>📸 Season picture</h2>
    <p class="muted small-text">A picture of ${y}'s award winners, games and goals ${seasonOver(y) ? 'for the whole season' : 'so far'}, ready for the group chat.</p>
    <div class="btn-row"><button class="btn wa" data-act="season-pic">Share picture</button><button class="btn ghost" data-act="season-pic-save">Save picture</button></div></section>`;
}
function seasonFacts(y) {
  const games = state.matches.filter((m) => m.status === 'completed' && matchYear(m) === y);
  const ids = new Set(games.map((m) => m.id));
  return {
    games: games.length,
    goals: games.reduce((t, m) => t + (m.score_a || 0) + (m.score_b || 0), 0),
    players: new Set(state.mp.filter((r) => ids.has(r.match_id)).map((r) => r.player_id)).size,
    rows: awardResults(y).filter((r) => r.holders.length),
  };
}
async function buildSeasonImage(y) {
  const f = seasonFacts(y);
  try { await document.fonts?.load('700 40px "Barlow Condensed"'); await document.fonts?.load('600 30px Barlow'); } catch { /* system fonts */ }
  const W = 1080, rowH = 150, top0 = 340;
  const H = top0 + Math.max(f.rows.length, 1) * rowH + 70;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const D = '"Barlow Condensed", "Arial Narrow", sans-serif', B = 'Barlow, system-ui, sans-serif';
  const fit = (t, max) => { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
  const box = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  x.fillStyle = '#edf1f4'; x.fillRect(0, 0, W, H);
  for (let i = 0; i * 90 < W; i++) { x.fillStyle = i % 2 ? '#388a5a' : '#2f7d4e'; x.fillRect(i * 90, 0, 90, 294); } // pitch stripes
  x.fillStyle = '#245f3b'; x.fillRect(0, 288, W, 6);
  x.textAlign = 'center'; x.fillStyle = '#fff';
  x.font = `700 84px ${D}`; x.fillText(fit(APP_NAME.toUpperCase(), W - 80), W / 2, 110);
  x.fillStyle = '#ffd34d'; x.font = `700 60px ${D}`; x.fillText(`${y} ${seasonOver(y) ? 'FINAL' : 'SEASON'} AWARDS`, W / 2, 185);
  x.fillStyle = '#fff'; x.font = `600 34px ${B}`;
  x.fillText(`${plural(f.games, 'game')} · ${plural(f.goals, 'goal')} · ${plural(f.players, 'player')}`, W / 2, 252);
  if (!f.rows.length) {
    x.fillStyle = '#5b6778'; x.font = `600 36px ${B}`; x.fillText('No awards won yet. Check back after a few more games!', W / 2, top0 + 70);
  }
  f.rows.forEach((r, i) => {
    const t = top0 + i * rowH, h = rowH - 20;
    x.fillStyle = '#ffffff'; box(40, t, W - 80, h, 22); x.fill();
    x.strokeStyle = '#d6dde5'; x.lineWidth = 2; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#14213d'; x.font = `60px ${B}`; if (r.a.icon === 'header' && HEADER_IMG.complete && HEADER_IMG.naturalWidth) x.drawImage(HEADER_IMG, 120 - 34, t + h / 2 - 34, 68, 68); else x.fillText(icoText(r.a.icon), 120, t + h / 2 + 4);
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    x.fillStyle = '#2f7d4e'; x.font = `700 38px ${D}`; x.fillText(fit(r.a.name.toUpperCase() + (r.provisional ? ' (PROVISIONAL)' : ''), W - 260), 190, t + 52);
    const val = MEASURES[r.a.measure].fmt(r.value);
    x.font = `600 30px ${B}`; const vw = x.measureText(val).width;
    x.textAlign = 'right'; x.fillStyle = '#5b6778'; x.fillText(val, W - 70, t + 102);
    x.textAlign = 'left'; x.fillStyle = '#14213d'; x.font = `600 40px ${B}`;
    x.fillText(fit(r.holders.map(pname).join(' & '), W - 70 - vw - 30 - 190), 190, t + 102);
  });
  x.textAlign = 'center'; x.fillStyle = '#5b6778'; x.font = `500 26px ${B}`;
  x.fillText(`Worked out from every finished game in ${y}`, W / 2, H - 30);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}
function seasonCaption(y) {
  const f = seasonFacts(y);
  let t = `🏆 *${APP_NAME}* – ${y} season awards\n${plural(f.games, 'game')} · ${plural(f.goals, 'goal')}`;
  f.rows.forEach((r) => { t += `\n${icoText(r.a.icon)} ${r.a.name}: ${r.holders.map(pname).join(' & ')}${r.provisional ? ' (provisional)' : ''}`; });
  return t;
}

/* ---------------------------------------------------------------- view: me */
function viewMe() {
  const p = state.profile;
  return `<h1>Your profile</h1>
  <section class="card photo-card">
    <div class="photo-row">${disc({ name: p.display_name, avatar_url: p.avatar_url })}
      <div><b>Your photo</b><p class="muted small-text" style="margin:2px 0 8px">Shown in a small circle on the pitch and in the stats. It's shrunk automatically.</p>
        <div class="btn-row" style="margin:0"><label class="btn small" for="photo-file">${p.avatar_url ? 'Change photo' : 'Add photo'}</label>
        ${p.avatar_url ? '<button class="btn ghost small" data-act="photo-remove">Remove</button>' : ''}</div>
        <input type="file" id="photo-file" accept="image/*" hidden></div></div>
  </section>
  <section class="card"><form data-form="rename">
    <label class="field"><span>Your name</span><input type="text" id="my-name" maxlength="40" value="${esc(p.display_name)}" autocomplete="name" required></label>
    <button class="btn block" type="submit">Save name</button>
    <p class="muted small-text" style="margin:10px 0 0">Shown on the pitch and in the stats. Changing it updates your past games too.</p>
  </form></section>
  ${canSee('player_cards') && myPlayer() ? `<section class="card"><h2>Your player card</h2><p class="muted small-text">Form, win rate, goals, best teammate and nemesis${canSee('awards') ? ', plus any awards you hold' : ''}.</p><a class="btn block" href="#/player/${myPlayer().id}">See your player card</a></section>` : ''}
  ${pushProfileCard()}
  ${homeHowTo()}
  <section class="card"><p style="margin:0 0 12px">Signed in as <b>${esc(p.email || '@' + p.github_username)}</b></p>
    <button class="btn ghost block" data-act="signout">Sign out</button></section>`;
}

function inviteLink(token) {
  return `${location.origin}${location.pathname}?invite=${token}`;
}
function invitePanel() {
  const iv = ui.invite;
  if (!iv) return '';
  const g = { name: iv.name };
  const msg = `Hi ${g.name}! You're invited to join ${APP_NAME}. Open this link and sign in with your email, and your games and stats will be waiting: ${iv.url}`;
  return `<div class="merge-panel"><h3>Invite link for ${esc(g.name)}</h3>
    <p class="small-text">Send this to ${esc(g.name)} only. It works once, for 14 days. When they open it and sign in with their email they're approved straight away${iv.isGuest ? ` and ${esc(g.name)}'s games, goals and awards move onto their login` : ''}.</p>
    <input type="text" readonly id="invite-url" value="${esc(iv.url)}" aria-label="Invite link" onfocus="this.select()">
    <div class="btn-row"><button class="btn" data-act="invite-copy">Copy link</button>
    <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Send on WhatsApp</a>
    <button class="btn ghost" data-act="invite-close">Done</button></div></div>`;
}

function mergePanel() {
  const g = ui.merge && player(ui.merge);
  if (!g) { ui.merge = null; return ''; }
  const opts = state.players.filter((p) => p.id !== g.id)
    .sort((a, b) => (!!b.profile_id - !!a.profile_id) || a.name.localeCompare(b.name));
  return `<div class="merge-panel"><h3>Merge ${esc(g.name)} into…</h3>
    <p class="small-text">All of ${esc(g.name)}'s games, goals and man of the match awards move to the player you choose, and ${esc(g.name)} is removed. The chosen player keeps their own name. <b>This can't be undone.</b></p>
    <p class="muted small-text">The new member must have signed in and been approved first, so they appear in this list.</p>
    <label class="field"><span>Merge into</span><select id="merge-into"><option value="">Choose a player…</option>
      ${opts.map((p) => `<option value="${p.id}">${esc(p.name)}${p.profile_id ? '' : ' (guest)'}</option>`).join('')}</select></label>
    <div class="btn-row"><button class="btn" data-act="merge-confirm">Merge players</button><button class="btn ghost" data-act="merge-cancel">Cancel</button></div></div>`;
}

/* --------------------------------------------------------------- view: admin */
// A section that folds away: tap the heading to open or close it. Remembered while the app is open.
// Admin → Season (Release 2.7): close this year's season once its last game is in, or reopen it.
function seasonFold() {
  if (state.settingsMissing) return '';
  const cy = calYear(), end = seasonEnd(cy);
  const unscored = state.matches.filter((m) => m.status !== 'completed' && m.played_on.startsWith(String(cy)) && m.played_on <= (end || today())).length;
  const body = end
    ? `<p class="small-text" style="margin-top:0">The ${cy} season was closed after ${esc(fmtShort(end))}. Its awards and season picture are final, and <b>On Fire</b> went to the longest unbeaten run of the season. Games after that count towards ${cy + 1}.</p>
       <button class="btn ghost" data-act="season-reopen" data-y="${cy}">Reopen the ${cy} season</button>`
    : `<p class="muted small-text" style="margin-top:0">Once the last game of the year has its final score, close the season. Its awards and season picture become final, <b>On Fire</b> goes to the longest unbeaten run of the season, and any game after today counts towards ${cy + 1}. If you don't, the season closes itself on 31 December.</p>
       ${unscored ? `<p class="small-text warn-note">${plural(unscored, 'game')} this year ${unscored === 1 ? 'still needs' : 'still need'} a final score.</p>` : ''}
       <button class="btn" data-act="season-close" data-y="${cy}">Close the ${cy} season</button>`;
  return fold('season', 'Season', esc(end ? `${cy} closed` : `${cy} open`), body);
}

function fold(key, title, meta, body, forceOpen = false) {
  const open = forceOpen || ui.fold.has(key);
  return `<details class="card fold" data-fold="${key}" ${open ? 'open' : ''}>
    <summary><h2>${title}</h2><span class="fold-meta">${meta}</span><i class="chev" aria-hidden="true"></i></summary>
    <div class="fold-body">${body}</div></details>`;
}
function viewAdmin() {
  const me = state.session.user.id;
  const pending = state.profiles.filter((p) => !p.is_approved);
  const members = state.profiles.filter((p) => p.is_approved);
  const pName = (p) => p.display_name || p.github_username || p.email;
  const handle = (p) => (p.github_username ? '@' + p.github_username : p.email || '');
  const guests = state.players.filter((p) => !p.profile_id).length;
  const playerMeta = `${state.players.filter((p) => p.active).length} active, ${plural(guests, 'guest')}`;
  const homeCount = members.filter((p) => state.home?.[p.id]).length;
  const seenWeek = members.filter((p) => state.seen?.[p.id] && Date.now() - new Date(state.seen[p.id].last_at) < 7 * 864e5).length;
  const seenSummary = state.seenMissing ? '' : state.seen ? `<p class="muted small-text"><b>${seenWeek} of ${members.length}</b> have been on the app in the last 7 days. Visits are recorded from Release 2 onwards.</p>` : '';
  const notYet = members.filter((p) => !state.home?.[p.id]);
  const homeSummary = state.homeMissing
    ? '<p class="small-text warn-note">To see who has the app on their home screen, run <b>supabase/migration_home_screen.sql</b> in the Supabase SQL editor.</p>'
    : `<div class="hs-sum"><div class="hs-num"><b>${homeCount}</b><span>of ${members.length}</span></div>
      <div><b>have the app on their home screen</b><small>Someone counts once they open it from the icon. Only admins see this.</small></div></div>
      ${notYet.length ? `<button class="btn ghost small" data-act="copy-home-nudge" style="margin:0 0 12px">Copy a reminder for the ${notYet.length === 1 ? 'one' : notYet.length} who haven't</button>` : ''}
      ${ui.homeNudge ? `<textarea class="nudge-text" readonly rows="4" aria-label="Reminder to copy" onfocus="this.select()">${esc(ui.homeNudge)}</textarea>` : ''}`;
  return `<h1>Admin</h1>
  <section class="card"><h2>Waiting for approval</h2>
    ${pending.length ? `<ul class="plist">${pending.map((p) => `<li>${disc({ name: pName(p), avatar_url: p.avatar_url })}<div class="who">${esc(pName(p))}<small>${esc(handle(p))}</small></div>
      <button class="btn small" data-act="approve" data-id="${p.id}">Approve</button></li>`).join('')}</ul>`
      : '<p class="muted" style="margin:0">Nobody is waiting. Friends who sign in with GitHub will appear here.</p>'}
  </section>
  <section class="card"><h2>Invite someone new</h2>
    <p class="muted small-text">Makes a one-time link that skips the approval step. Send it only to the person it's for.</p>
    <div class="inline-add"><input type="text" id="invite-new-name" maxlength="40" placeholder="Their name" autocomplete="off" aria-label="Their name"><button class="btn" data-act="invite-new">Create link</button></div>
    ${ui.invite && !ui.invite.isGuest ? invitePanel() : ''}
  </section>
  ${fold('members', 'Members', esc(state.homeMissing ? plural(members.length, 'member') : `${homeCount} of ${members.length} on home screen`), `    ${homeSummary}
    ${seenSummary}
    <p class="muted small-text">Organisers can draw teams and add guests. Any organiser can enter a game's final score. On games they drew, they can also correct the score, fill in goals, run the vote and delete the game until the score is in. Admins can do all of that on every game, and manage members.</p>
    <ul class="plist">
    ${members.map((p) => `<li class="wrap">${disc({ name: pName(p), avatar_url: p.avatar_url })}<div class="who">${esc(pName(p))}<small>${esc(handle(p))}${p.is_admin ? ' · admin' : p.can_organise ? ' · can draw teams' : ''}${p.id === me ? ' · you' : ''}</small>${state.homeMissing ? '' : homeTag(p)}${state.seen ? seenTag(p) : ''}${pushTag(p)}</div>
      ${p.id === me ? '' : `<div class="acts">
        ${p.is_admin ? '' : `<button class="btn ghost small" data-act="toggle-organiser" data-id="${p.id}" data-v="${p.can_organise ? 0 : 1}">${p.can_organise ? 'Stop drawing teams' : 'Let them draw teams'}</button>`}
        <button class="btn ghost small" data-act="toggle-admin" data-id="${p.id}" data-v="${p.is_admin ? 0 : 1}">${p.is_admin ? 'Remove admin' : 'Make admin'}</button>
        <button class="btn danger small" data-act="revoke" data-id="${p.id}">Remove</button></div>`}</li>`).join('')}
  </ul>`)}
  ${fold('players', 'Players', esc(playerMeta), `    <p class="muted small-text">Inactive players don't appear when picking a game but keep their stats. If a guest joins the group, use <b>Merge</b> to move their history onto their new login.</p>
    ${mergePanel()}${ui.invite && ui.invite.isGuest ? invitePanel() : ''}
    <ul class="plist">${state.players.map((p) => `<li class="wrap">${disc(p)}<div class="who">${esc(p.name)}${p.profile_id ? '' : '<small>Guest</small>'}</div>
      <div class="acts"><button class="btn ghost small" data-act="toggle-active" data-id="${p.id}" data-v="${p.active ? 0 : 1}">${p.active ? 'Set inactive' : 'Set active'}</button>
      ${p.profile_id ? '' : `<button class="btn ghost small" data-act="invite-link" data-id="${p.id}">Invite link</button><button class="btn ghost small" data-act="merge-start" data-id="${p.id}">Merge…</button>`}</div></li>`).join('')}</ul>
    <div style="margin-top:14px"><label class="field"><span>Add a guest player</span><input type="text" id="guest-name" maxlength="40" placeholder="Name" autocomplete="off"></label>
    <button class="btn block" data-act="add-guest">Add player</button>
    <p class="muted small-text" style="margin:8px 0 0">Guests can be picked for teams and you can enter their goals, but they can't vote.</p></div>
`, !!(ui.merge || ui.invite?.isGuest))}
  ${fold('features', 'Features', esc(state.featuresMissing ? 'Needs a database update' : `${FEATURES.filter(([k]) => featureLive(k)).length} of ${FEATURES.length} live`), `    <p class="muted small-text">Choose when new features go live. While a feature is off, only admins can see it, so you can try it first.</p>
    ${state.featuresMissing ? '<p class="small-text warn-note">Feature switches need a quick database update: run <b>supabase/migration_release_2.sql</b> in the Supabase SQL editor. Until then these stay admin-only.</p>' : ''}
    <ul class="plist">${FEATURES.map(([k, name, desc]) => `<li class="wrap feature-row"><div class="who">${name} <span class="badge ${featureLive(k) ? 'win' : ''}">${featureLive(k) ? 'Live' : 'Admins only'}</span><small>${esc(desc)}</small></div>
      <div class="acts"><button class="btn ${featureLive(k) ? 'ghost' : ''} small" data-act="feature" data-k="${k}" data-v="${featureLive(k) ? 0 : 1}" ${state.featuresMissing ? 'disabled' : ''}>${featureLive(k) ? 'Hide from players' : 'Set live'}</button>
      ${k === 'awards' ? '<a class="btn ghost small" href="#/awards/edit">Edit awards</a>' : ''}</div></li>`).join('')}</ul>`)}
  ${seasonFold()}
  ${notifyFold()}
  ${teamsFold()}
  ${fold('rules', 'Draw rules', esc(rulesVis() === 'organisers' ? 'Organisers and admins' : RULES_VIS[rulesVis()][0]), `    <p class="muted small-text">Who can see a game's draw rules (like "Ben and Tom play apart") on the game page once the teams are saved. Organisers always see them while drawing.</p>
    ${state.settingsMissing ? '<p class="small-text warn-note">This setting needs a quick database update: run <b>supabase/migration_rules_visibility.sql</b> in the Supabase SQL editor. Until then everyone can see them, as before.</p>' : ''}
    <div class="seg three" role="group" aria-label="Who can see draw rules">${Object.entries(RULES_VIS).map(([k, [l, sub]]) => `<button class="${rulesVis() === k ? 'on' : ''}" data-act="rules-vis" data-v="${k}" aria-pressed="${rulesVis() === k}" ${state.settingsMissing ? 'disabled' : ''}>${l}<small>${sub}</small></button>`).join('')}</div>
    <p class="muted small-text" style="margin:10px 0 0">${RULES_VIS[rulesVis()][2]}</p>`)}
  <section class="card"><h2>Back up your data</h2>
    <p class="muted small-text">Downloads every game, line-up, score and goal tally as a file to keep. (Individual man of the match votes are never included.)</p>
    <button class="btn ghost block" data-act="backup">Download backup</button>
  </section>`;
}

/* ------------------------------------------------------------------ actions */
const num = (id) => { const v = document.getElementById(id)?.value; return v === '' || v == null ? null : parseInt(v, 10); };

const actions = {
  async 'login-github'(el) {
    await busy(el, async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
    });
  },
  reload() { location.reload(); },
  'other-email'() { ui.loginEmail = null; showLogin(); },
  async 'install-app'(el) {
    if (!installOffer) return route(true);
    const offer = installOffer;
    await busy(el, async () => {
      offer.prompt();
      const { outcome } = await offer.userChoice;
      installOffer = null;
      if (outcome !== 'accepted') toast('No problem. You can add it later from your profile');
      route(true);
    });
  },
  async 'push-on'(el) {
    await busy(el, async () => {
      const sub = await PUSH.on(pushKey());
      await savePushSub(sub);
      state.pushSub = sub?.endpoint || null;
      toast('Notifications are on for this phone');
      await route(true);
    });
  },
  async 'push-off'(el) {
    await busy(el, async () => {
      const sub = await PUSH.off();
      if (sub?.endpoint) await sb.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
      state.pushSub = null;
      toast('Notifications are off for this phone');
      await route(true);
    });
  },
  'push-later'() { try { localStorage.setItem(PUSH_LATER, String(Date.now() + 30 * 864e5)); } catch { /* shows again next time */ } toast('Hidden for now. You can turn them on in your profile any time'); route(true); },
  async 'push-test'(el) {
    await busy(el, async () => {
      if (pushStatus() !== 'on') throw new Error('Turn notifications on for this phone first (Profile → Notifications)');
      const { data, error } = await sb.functions.invoke('push', { body: { kind: 'test' } });
      if (error) throw new Error('The push function isn\'t answering. Has it been added in Supabase (RELEASE-2.7.md)?');
      if (data?.error) throw new Error(data.error);
      toast(data?.sent ? 'Sent. It should arrive in a few seconds' : 'Nothing was sent: this phone isn\'t on your account yet. Turn notifications off and on again.', !data?.sent);
    });
  },
  async 'notify-set'(el) {
    await busy(el, async () => {
      const { error } = await sb.rpc('set_notify', { p_key: el.dataset.k, p_value: el.dataset.v });
      if (error) throw error;
      toast(el.dataset.k === 'notify_live' ? (el.dataset.v === 'on' ? 'Notifications are live' : 'Notifications are off') : 'Saved');
      await refresh();
    });
  },
  async 'push-keys-make'(el) {
    if (pushKey() && !confirm('Make new keys? Every phone that has notifications on will need to turn them on again, and you\'ll need to put the new keys into Supabase.')) return;
    await busy(el, async () => {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const pub = b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), priv = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d;
      const { error } = await sb.rpc('set_notify', { p_key: 'push_public_key', p_value: pub });
      if (error) throw error;
      ui.pushKeys = { pub, priv };
      ui.fold.add('notify');
      await refresh();
    });
  },
  async 'push-keys-copy'() {
    const k = ui.pushKeys; if (!k) return;
    try { await navigator.clipboard.writeText(`VAPID_PUBLIC_KEY\n${k.pub}\n\nVAPID_PRIVATE_KEY\n${k.priv}\n`); toast('Copied'); } catch { toast('Couldn\'t copy: select each box and copy it', true); }
  },
  'push-keys-done'() { if (confirm('Have you put both keys into Supabase? The private key can\'t be shown again.')) { ui.pushKeys = null; route(true); } },
  'home-later'() { setHomeHidden(); toast('Hidden for now. The steps are in your profile any time'); route(true); },
  'home-tab'(el) { ui.homeTab = el.dataset.v; route(true); },
  async 'copy-home-nudge'() {
    const names = state.profiles.filter((p) => p.is_approved && !state.home?.[p.id]).map((p) => firstName(p.display_name || p.email));
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '';
    const text = `${list}: add ${APP_NAME} to your home screen so it opens like an app. Open ${location.origin + location.pathname} on your phone and follow the steps on the Matches page (or Profile → Add to your home screen).`;
    try { await navigator.clipboard.writeText(text); ui.homeNudge = null; toast(`Reminder copied for ${names.length} ${names.length === 1 ? 'person' : 'people'}: paste it into WhatsApp`); }
    catch { ui.homeNudge = text; route(true); } // copying blocked: show the text to copy by hand
  },
  async 'copy-site'() {
    const v = document.getElementById('site-url')?.value || '';
    try { await navigator.clipboard.writeText(v); toast('Link copied'); } catch { document.getElementById('site-url')?.select(); }
  },
  async 'confirm-link'(el) {
    const link = pendingLink;
    if (!link) return showLogin();
    await busy(el, async () => {
      const { error } = await sb.auth.verifyOtp({ token_hash: link.token_hash, type: link.type });
      clearPendingLink();
      if (error) { ui.linkExpired = true; showLogin(); }
      // on success the sign-in event takes over and opens the app
    });
  },
  'link-cancel'() { clearPendingLink(); showLogin(); },
  async 'signout-now'() { await sb.auth.signOut(); },
  async signout() { if (confirm('Sign out of ' + APP_NAME + '?')) await sb.auth.signOut(); },

  fmt(el) { ui.draft.format = +el.dataset.v; ui.draft.teams = null; route(true); },
  draw() {
    const d = ui.draft;
    try {
      if (drawMode() === 'balanced') {
        const r = drawBalanced([...d.selected], d.format, d.rules, groupStrengths(), pname);
        d.teams = { A: r.A, B: r.B };
        d.balance = r.chanceA; // Team 1's chance of winning, shown as one line under the pitch
      } else {
        d.teams = drawTeams([...d.selected], d.format, d.rules, pname);
        d.balance = null;
      }
    } catch (e) { return toast(errMsg(e), true); }
    d.animate = true;
    route(true).then(() => document.getElementById('drawn')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  },
  'draw-mode'(el) {
    if (el.dataset.v === 'balanced' && !canBalance()) return;
    ui.drawMode = el.dataset.v;
    ui.draft.teams = null; ui.draft.balance = null;
    route(true);
  },
  'rule-type'(el) { ui.draft.ruleType = el.dataset.v; ui.draft.rulePick = new Set(); route(true); },
  'add-rule'() {
    const d = ui.draft;
    const ids = [...d.rulePick].filter((id) => d.selected.has(id));
    const next = { together: [...d.rules.together], apart: [...d.rules.apart] };
    if (d.ruleType === 'together') {
      if (ids.length < 2) return;
      if (ids.length > d.format) return toast(`A team only has ${d.format} players`, true);
      next.together.push(ids);
    } else {
      if (ids.length !== 2) return toast('Pick exactly two players to keep apart', true);
      next.apart.push(ids);
    }
    try {
      validateRules([...d.selected], next, pname);
      if (d.selected.size === d.format * 2) drawTeams([...d.selected], d.format, next, pname); // dry run: can these rules be met?
    } catch (e) { return toast(errMsg(e), true); }
    d.rules = next; d.rulePick = new Set(); d.teams = null;
    route(true);
  },
  'remove-rule'(el) {
    const d = ui.draft;
    d.rules[el.dataset.type].splice(+el.dataset.i, 1);
    d.teams = null;
    route(true);
  },
  async 'add-guest-inline'(el) {
    const name = document.getElementById('new-guest').value.trim();
    if (!name) return toast('Enter the guest\'s name', true);
    await busy(el, async () => {
      const { data, error } = await sb.from('players').insert({ name }).select().single();
      if (error) throw error;
      await loadAll();
      ui.draft.selected.add(data.id);
      ui.draft.teams = null;
      toast(`${name} added and selected`);
      await route(true);
    });
  },
  async 'save-match'(el) {
    await busy(el, async () => {
      const d = ui.draft;
      const hasRules = d.rules.together.length || d.rules.apart.length;
      const { data: id, error } = await sb.rpc('create_match', {
        p_date: d.date, p_format: d.format, p_team_a: d.teams.A, p_team_b: d.teams.B, p_rules: hasRules ? d.rules : null,
        p_name_a: ui.style.draft.A.name.trim() || null, p_colour_a: ui.style.draft.A.colour,
        p_name_b: ui.style.draft.B.name.trim() || null, p_colour_b: ui.style.draft.B.colour,
      });
      if (error) throw error;
      const ba = cleanBadge(ui.style.draft.A.badge), bb = cleanBadge(ui.style.draft.B.badge);
      if (!state.teamsMissing && (ba || bb)) await sb.from('matches').update({ team_a_badge: ba, team_b_badge: bb }).eq('id', id);
      ui.draft = { date: today(), format: d.format, selected: new Set(), teams: null, animate: false, rules: { together: [], apart: [] }, ruleType: 'together', rulePick: new Set() };
      ui.style.draft = freshStyle();
      await loadAll();
      toast('Game saved');
      pushNotify('teams_out', id);
      location.hash = '#/match/' + id;
    });
  },
  'edit-lineup'(el) { ui.edit = { m: el.dataset.m, pid: null }; route(true); },
  'edit-done'() { ui.edit = null; route(true); },
  'edit-pick'(el) {
    ui.edit = { m: el.dataset.m, pid: ui.edit?.pid === el.dataset.pid ? null : el.dataset.pid };
    route(true).then?.(() => document.getElementById('edit-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  },
  async 'edit-replace'(el) {
    const sub = document.getElementById('edit-sub')?.value;
    if (!sub) return toast('Choose who replaces them', true);
    await lineupChange(el, 'replace_player', { p_match: el.dataset.m, p_out: ui.edit.pid, p_in: sub },
      `${pname(sub)} is in for ${pname(ui.edit.pid)}`);
  },
  async 'edit-guest'(el) {
    const name = document.getElementById('edit-guest')?.value.trim();
    if (!name) return toast('Enter the guest\'s name', true);
    await busy(el, async () => {
      const { data, error } = await sb.from('players').insert({ name }).select('id').single();
      if (error) throw error;
      const out = ui.edit.pid;
      const r = await sb.rpc('replace_player', { p_match: el.dataset.m, p_out: out, p_in: data.id });
      if (r.error) { await refresh(); throw r.error; }
      toast(`${name} is in for ${pname(out)}`);
      ui.edit = { m: el.dataset.m, pid: null };
      await refresh();
    });
  },
  async 'edit-swap'(el) {
    const other = document.getElementById('edit-swap')?.value;
    if (!other) return toast('Choose who to swap with', true);
    const a = ui.edit.pid, mid = el.dataset.m;
    const row = (pid) => state.mp.find((x) => x.match_id === mid && x.player_id === pid);
    const hadGoals = [a, other].filter((pid) => row(pid)?.goals_recorded);
    await lineupChange(el, 'swap_players', { p_match: mid, p_a: a, p_b: other },
      `${pname(a)} and ${pname(other)} swapped teams`);
    const m = state.matches.find((x) => x.id === mid);
    if (m?.status === 'completed') {
      const cleared = hadGoals.filter((pid) => !row(pid)?.goals_recorded);
      if (cleared.length) toast(`Swapped. ${cleared.map(pname).join(' and ')} need${cleared.length === 1 ? 's' : ''} to add their goals again`);
    }
  },
  'share-mode'(el) { ui.shareMode = el.dataset.v; route(true); },
  async 'share-image'(el) {
    const m = state.matches.find((x) => x.id === el.dataset.m);
    if (!m) return;
    await busy(el, async () => {
      const blob = await buildLineupImage(m);
      const file = new File([blob], `${APP_NAME.replace(/\s+/g, '-')}-${m.played_on}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], text: shareCaption(m) }); }
        catch (e) { if (e?.name !== 'AbortError') throw e; }   // closing the share menu is fine
      } else {
        downloadBlob(blob, file.name);
        toast('Picture saved. Attach it in WhatsApp');
      }
    });
  },
  async 'save-image'(el) {
    const m = state.matches.find((x) => x.id === el.dataset.m);
    if (!m) return;
    await busy(el, async () => {
      const blob = await buildLineupImage(m);
      downloadBlob(blob, `${APP_NAME.replace(/\s+/g, '-')}-${m.played_on}.png`);
      toast('Picture saved');
    });
  },
  async 'copy-lineup'(el) {
    const m = state.matches.find((x) => x.id === el.dataset.m);
    if (!m) return;
    const text = shareText(m);
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
    }
    toast('Copied. Paste it into your chat');
  },
  async 'season-close'(el) {
    const y = +el.dataset.y;
    if (!confirm(`Close the ${y} season today? Its awards and season picture become final, and any game after today counts towards ${y + 1}. You can reopen it if you need to.`)) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('set_season_end', { p_year: y, p_last_day: today() });
      if (error) throw /set_season_end/.test(error.message || '') ? new Error('Closing a season needs a quick database update: run supabase/migration_release_2_7.sql') : error;
      ui.yearPicked = false; // move on to the new season
      toast(`${y} season closed: its awards are final`);
      await refresh();
    });
  },
  async 'season-reopen'(el) {
    const y = +el.dataset.y;
    if (!confirm(`Reopen the ${y} season? Its awards stop being final, and any games played since it closed count towards ${y} again.`)) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('set_season_end', { p_year: y, p_last_day: null });
      if (error) throw error;
      ui.yearPicked = false;
      toast(`${y} season reopened`);
      await refresh();
    });
  },
  year(el) { ui.year = +el.dataset.y; ui.yearPicked = true; route(true); },
  'open-fold'(el) { ui.fold.add(el.dataset.k); },
  async feature(el) {
    const k = el.dataset.k, on = el.dataset.v === '1';
    await busy(el, async () => {
      const { error } = await sb.rpc('set_feature', { p_key: k, p_on: on });
      if (error) throw error;
      toast(`${FEATURES.find((f) => f[0] === k)[1].replace(/^\S+\s/, '')} ${on ? 'is now live for everyone' : 'is hidden from players'}`);
      await refresh();
    });
  },
  async 'season-pic'(el) {
    const y = ui.year;
    await busy(el, async () => {
      const blob = await buildSeasonImage(y);
      const file = new File([blob], `${APP_NAME.replace(/\s+/g, '-')}-${y}-awards.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], text: seasonCaption(y) }); }
        catch (e) { if (e?.name !== 'AbortError') throw e; }
      } else {
        downloadBlob(blob, file.name);
        toast('Picture saved. Attach it in WhatsApp');
      }
    });
  },
  async 'season-pic-save'(el) {
    const y = ui.year;
    await busy(el, async () => {
      downloadBlob(await buildSeasonImage(y), `${APP_NAME.replace(/\s+/g, '-')}-${y}-awards.png`);
      toast('Picture saved');
    });
  },
  async 'copy-chase'(el) {
    const m = state.matches.find((x) => x.id === el.dataset.m);
    if (!m) return;
    const goals = rosterOf(m.id).filter((r) => !r.goals_recorded && player(r.player_id)?.profile_id).map((r) => firstName(pname(r.player_id)));
    let votes = [];
    if (!m.motm_closed) {
      const { data } = await sb.rpc('motm_waiting', { p_match: m.id });
      votes = (data || []).map((r) => firstName(pname(r.player_id)));
    }
    let text = `⚽ *${APP_NAME}* – ${dateObj(m.played_on).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}\nStill to do:`;
    if (goals.length) text += `\n• Add your goals: ${goals.join(', ')}`;
    if (votes.length) text += `\n• Vote for man of the match: ${votes.join(', ')}`;
    text += `\n${lineupUrl(m)}`;
    try { await navigator.clipboard.writeText(text); ui.chaseText = null; toast('Reminder copied: paste it into WhatsApp'); }
    catch { ui.chaseText = { m: m.id, text }; route(true); } // copying blocked: show the text to copy by hand
  },
  'award-edit'(el) { ui.awardEdit = el.dataset.id; route(true); },
  'award-new'() { ui.awardEdit = 'new'; route(true); },
  'award-cancel'() { ui.awardEdit = null; route(true); },
  'award-ico'(el) {
    const i = document.getElementById('aw-icon');
    if (i) i.value = el.dataset.e;
    el.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
  },
  async 'award-toggle'(el) {
    const on = el.dataset.v === '1';
    await busy(el, async () => {
      const { error } = await sb.rpc('set_award_enabled', { p_id: el.dataset.id, p_on: on });
      if (error) throw error;
      toast(on ? 'Award switched on' : 'Award switched off');
      await refresh();
    });
  },
  async 'award-delete'(el) {
    const a = awardList().find((x) => x.id === el.dataset.id);
    if (!a || !confirm(`Delete ${a.name}? This can't be undone.`)) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('delete_award', { p_id: a.id });
      if (error) throw error;
      ui.awardEdit = null;
      toast('Award deleted');
      await refresh();
    });
  },
  async 'award-restore'(el) {
    const a = awardList().find((x) => x.id === el.dataset.id);
    const o = a && STANDARD_AWARDS.find((x) => x.key === a.key);
    if (!o) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('save_award', { p_id: a.id, p_name: o.name, p_icon: o.icon, p_description: o.description, p_measure: o.measure,
        p_direction: o.direction, p_min_games: o.min_games, p_min_value: o.min_value, p_enabled: a.enabled });
      if (error) throw error;
      ui.awardEdit = null;
      toast(`${o.name} is back to the original`);
      await refresh();
    });
  },
  async 'rules-vis'(el) {
    await busy(el, async () => {
      const { error } = await sb.rpc('set_setting', { p_key: 'draw_rules_visible', p_value: el.dataset.v });
      if (error) throw error;
      toast({ everyone: 'Draw rules: everyone can see them', organisers: 'Draw rules: organisers and admins only', nobody: 'Draw rules: hidden on game pages' }[el.dataset.v]);
      await refresh();
    });
  },
  async 'invite-link'(el) {
    await busy(el, async () => {
      const { data, error } = await sb.rpc('create_invite', { p_player: el.dataset.id });
      if (error) throw error;
      ui.invite = { id: el.dataset.id, name: player(el.dataset.id)?.name || 'there', isGuest: true, url: inviteLink(data) };
      ui.merge = null;
      route(true);
    });
  },
  async 'invite-copy'(el) {
    const url = ui.invite?.url;
    if (!url) return;
    try { await navigator.clipboard.writeText(url); toast('Link copied'); }
    catch { const i = document.getElementById('invite-url'); i?.select(); toast('Press and hold the link to copy it'); }
  },
  async 'invite-new'(el) {
    const name = document.getElementById('invite-new-name').value.trim();
    if (!name) return toast('Enter their name first', true);
    await busy(el, async () => {
      const { data, error } = await sb.rpc('create_invite_new', { p_name: name });
      if (error) throw error;
      ui.invite = { name, isGuest: false, url: inviteLink(data) };
      ui.merge = null;
      route(true);
    });
  },
  'invite-close'() { ui.invite = null; route(true); },
  'merge-start'(el) { ui.merge = el.dataset.id; ui.invite = null; route(true); },
  'merge-cancel'() { ui.merge = null; route(true); },
  async 'merge-confirm'(el) {
    const into = document.getElementById('merge-into')?.value;
    const from = ui.merge;
    if (!into) return toast('Choose who to merge into', true);
    if (!confirm(`Merge ${pname(from)} into ${pname(into)}? This can't be undone.`)) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('merge_players', { p_from: from, p_into: into });
      if (error) throw error;
      ui.merge = null;
      toast('Players merged');
      await refresh();
    });
  },
  'pick-team'(el) { // a saved team for this side, or Other for a one-off
    const st = ui.style[el.dataset.ctx];
    if (!st) return;
    const t = el.dataset.team, o = t === 'A' ? 'B' : 'A', x = savedTeams().find((k) => k.id === el.dataset.id);
    if (!x) { if (st[t].team) st[t] = { name: '', colour: st[t].colour, badge: null, team: null }; return route(true); }
    if (st[o].team === x.id) { const was = st[t]; st[t] = st[o]; st[o] = was; return route(true); } // picking the other side's team swaps them
    if (st[o].colour === x.colour) return toast(`${tName(st, o)} are already in ${pal(x.colour).label.toLowerCase()}. Pick a team in another colour.`, true);
    st[t] = teamStyle(x);
    route(true);
  },
  'bdg-set'(el) { // one choice in the Teams editor
    const ed = ui.bdg.team; if (!ed) return;
    const b = ed.badge, k = el.dataset.k, v = el.dataset.v;
    if (k === 'img') ed.img = v;
    else if (k === 'mode') b.e = v === 'e' ? b.e || BADGE_EMOJI[0] : '';
    else if (k === 'p') { b.p = v; if (v !== 'plain' && (!b.c2 || b.c2 === ed.colour)) b.c2 = otherColour(ed.colour); }
    else if (k === 'c2') { if (v === ed.colour) return toast('Pick a different colour from the main one', true); b.c2 = v; }
    else if (k === 'colour') { ed.colour = v; b.c = v; if (b.c2 === v) b.c2 = otherColour(v); }
    else b[k] = v; // shape, emoji
    route(true);
  },
  'team-edit'(el) {
    const teams = savedTeams(), t = teams.find((x) => x.id === el.dataset.id);
    if (t) {
      const cb = cleanBadge(t.badge);
      ui.bdg.team = { id: t.id, name: t.name, colour: t.colour, img: cb?.img || '', badge: cb && !cb.img ? cb : defaultBadge(t.name, t.colour), auto: false };
    } else {
      const used = new Set(teams.map((x) => x.colour)), c = BADGE_COLOURS.find((k) => !used.has(k)) || 'blue';
      ui.bdg.team = { id: null, name: '', colour: c, img: '', badge: defaultBadge('', c), auto: true };
    }
    ui.fold.add('teams'); route(true);
  },
  'team-cancel'() { ui.bdg.team = null; route(true); },
  async 'team-save'(el) {
    const ed = ui.bdg.team; if (!ed) return;
    const name = (document.getElementById('team-name')?.value ?? ed.name).trim();
    if (!name) return toast('Give the team a name', true);
    const badge = ed.img ? { img: ed.img } : cleanBadge({ ...ed.badge, c: ed.colour });
    await busy(el, async () => {
      const { error } = await sb.rpc('save_team', { p_id: ed.id, p_name: name, p_colour: ed.colour, p_badge: badge });
      if (error) throw error;
      ui.bdg.team = null;
      toast('Team saved');
      await refresh();
    });
  },
  async 'team-delete'(el) {
    if (!confirm('Delete this team? Games already saved with it keep its name, colour and badge.')) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('delete_team', { p_id: el.dataset.id });
      if (error) throw error;
      ui.bdg.team = null;
      toast('Team deleted');
      await refresh();
    });
  },
  'team-colour'(el) {
    const st = ui.style[el.dataset.ctx];
    if (!st) return;
    const t = el.dataset.team, o = t === 'A' ? 'B' : 'A', c = el.dataset.c;
    if (st[o].colour === c) st[o].colour = st[t].colour; // picking the other team's colour swaps them
    st[t].colour = c;
    route(true);
  },
  async 'save-team-style'(el) {
    const id = el.dataset.m, st = ui.style[id];
    if (!st) return;
    await busy(el, async () => {
      const { data, error } = await sb.from('matches').update({
        team_a_name: st.A.name.trim() || null, team_a_colour: st.A.colour,
        team_b_name: st.B.name.trim() || null, team_b_colour: st.B.colour,
        ...(state.teamsMissing ? {} : { team_a_badge: cleanBadge(st.A.badge), team_b_badge: cleanBadge(st.B.badge) }),
      }).eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Only the organiser who drew this game (or an admin) can change it');
      delete ui.style[id];
      toast(savedTeams().length ? 'Teams saved' : 'Team names and colours saved');
      await refresh();
    });
  },
  async 'toggle-organiser'(el) { await adminUpdate(el, 'profiles', { can_organise: el.dataset.v === '1' }, 'Updated'); },
  backup() {
    const data = {
      exported_at: new Date().toISOString(), app: APP_NAME,
      matches: [...state.matches].reverse().map((m) => ({
        date: m.played_on, format: m.format, status: m.status,
        team_a: matchStyle(m).A.name || pal(matchStyle(m).A.colour).label, team_b: matchStyle(m).B.name || pal(matchStyle(m).B.colour).label, score_team_a: m.score_a, score_team_b: m.score_b, drawn_by: drawnBy(m) || null,
        draw_rules: matchRules(m) ? [...(matchRules(m).together || []).map((g) => ruleText('together', g)), ...(matchRules(m).apart || []).map((g) => ruleText('apart', g))] : [],
        man_of_the_match: state.motm.filter((r) => r.match_id === m.id && r.is_winner).map((r) => pname(r.player_id)),
        screamer: screamerOf(m.id) ? pname(screamerOf(m.id)) : null,
        bicycle_kick: gaOf(m.id, 'bicycle') ? pname(gaOf(m.id, 'bicycle')) : null,
        header: gaOf(m.id, 'header') ? pname(gaOf(m.id, 'header')) : null,
        own_goals: ogsOf(m.id).map((r) => ({ for_team: r.for_team === 'A' ? 'team_a' : 'team_b', scored_by: r.player_id ? pname(r.player_id) : null })),
        bibs: bibsOf(m.id) ? pname(bibsOf(m.id).player_id) : null,
        lineup: rosterOf(m.id).map((r) => ({ player: pname(r.player_id), team: tName(matchStyle(m), r.team), goals: r.goals_recorded ? r.goals : null })),
      })),
      player_stats: state.stats.map(({ season, name, games, wins, draws, losses, goals_for, goals_against, personal_goals, motm }) => ({ season, name, games, wins, draws, losses, goals_for, goals_against, personal_goals, motm })),
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `real-socialdads-backup-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Backup downloaded');
  },
  async 'save-score'(el) {
    const a = num('sa'), b = num('sb');
    if (a == null || b == null || a < 0 || b < 0) return toast('Enter a score for both teams', true);
    await busy(el, async () => {
      const { error } = await sb.rpc('set_score', { p_match: el.dataset.m, p_a: a, p_b: b });
      if (error) throw error;
      toast('Score saved');
      pushNotify('full_time', el.dataset.m);
      await refresh();
    });
  },
  async 'og-add'(el) {
    const mid = el.dataset.m, t = el.dataset.t, v = document.getElementById(`og-${mid}-${t}`)?.value;
    if (!v) return toast('Choose who scored the own goal, or Not sure who', true);
    await busy(el, async () => {
      const { error } = await sb.rpc('add_own_goal', { p_match: mid, p_for_team: t, p_player: v === 'none' ? null : v });
      if (error) throw error;
      toast(v === 'none' ? 'Own goal added' : `Own goal added: ${pname(v)}`);
      await refresh();
    });
  },
  async 'og-remove'(el) {
    await busy(el, async () => {
      const { error } = await sb.rpc('remove_own_goal', { p_id: el.dataset.id });
      if (error) throw error;
      toast('Own goal removed');
      await refresh();
    });
  },
  async 'save-goals'(el) {
    const input = document.querySelector(`input[data-goals="${el.dataset.pid}"]`);
    const v = input?.value === '' ? 0 : parseInt(input.value, 10);
    if (Number.isNaN(v) || v < 0) return toast('Enter a number of goals', true);

    // On mobile, a focused number input can leave the virtual keyboard/touch
    // state in an awkward state when the whole match view is replaced. Blur it
    // before refreshing the data and DOM. The database remains the authority
    // for the collective team-goal limit.
    input?.blur();

    await busy(el, async () => {
      const { error } = await sb.rpc('set_goals', { p_match: el.dataset.m, p_player: el.dataset.pid, p_goals: v });
      if (error) throw error;
      toast('Goals saved');
      await refresh();
    });
  },
  async 'photo-remove'(el) {
    await busy(el, async () => {
      const { error } = await sb.rpc('set_my_avatar', { p_url: null });
      if (error) throw error;
      await sb.storage.from('avatars').remove([`${state.session.user.id}/avatar.jpg`]);
      const { data } = await sb.from('profiles').select('*').eq('id', state.session.user.id).single();
      if (data) state.profile = data;
      toast('Photo removed');
      renderShell();
      await refresh();
    });
  },
  pick(el) {
    const matchId = el.dataset.m;
    ui.choice[matchId] = el.dataset.pid;

    // Do not replace the whole match page just to show a vote selection.
    // Keeping the existing DOM is more reliable on mobile/touch browsers.
    const list = el.closest('.vote-list');
    list?.querySelectorAll('button[data-act="pick"]').forEach((button) => {
      const selected = button === el;
      button.setAttribute('aria-pressed', String(selected));
    });
    const cast = document.querySelector(`button[data-act="cast-vote"][data-m="${matchId}"]`);
    if (cast) cast.disabled = false;
  },
  'gaw-award'(el) { // which game award the organiser is giving
    const st = (ui.gaw[el.dataset.m] ||= { award: 'screamer', pick: null });
    st.award = el.dataset.k; st.pick = null;
    route(true);
  },
  'screamer-pick'(el) {
    const mid = el.dataset.m, st = (ui.gaw[mid] ||= { award: 'screamer', pick: null });
    st.pick = el.dataset.pid;
    // like the vote list: update the buttons in place rather than redrawing the page
    el.closest('.vote-list')?.querySelectorAll('button[data-act="screamer-pick"]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    const give = document.querySelector(`button[data-act="screamer-save"][data-m="${mid}"]`);
    if (give) give.disabled = el.dataset.pid === gaOf(mid, st.award);
  },
  async 'screamer-save'(el) {
    const mid = el.dataset.m, st = ui.gaw[mid], pid = st?.pick;
    if (!pid) return;
    const a = GAME_AWARDS.find((x) => x.key === st.award) || GAME_AWARDS[0];
    await busy(el, async () => {
      const { error } = await sb.rpc('set_match_award', { p_match: mid, p_award: a.key, p_player: pid });
      if (error) throw /Unknown award/.test(error.message || '') ? new Error(`The ${a.name} needs a quick database update: run supabase/migration_release_2_5.sql`) : error;
      st.pick = null;
      toast(`${icoText(a.icon)} ${a.name}: ${pname(pid)}`);
      await refresh();
    });
  },
  async 'bibs-save'(el) {
    const mid = el.dataset.m, pid = document.getElementById('bibs-' + mid)?.value;
    if (!pid) { toast('Choose who has the bibs'); return; }
    await busy(el, async () => {
      const { error } = await sb.rpc('set_bibs', { p_match: mid, p_player: pid });
      if (error) throw error;
      toast(`🎽 ${pname(pid)} has the bibs`);
      await refresh();
    });
  },
  async 'bibs-clear'(el) {
    await busy(el, async () => {
      const { error } = await sb.rpc('set_bibs', { p_match: el.dataset.m, p_player: null });
      if (error) throw error;
      toast('Bibs cleared');
      await refresh();
    });
  },
  async 'bibs-claim'(el) {
    const me = myPlayer()?.id;
    if (!me) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('set_bibs', { p_match: el.dataset.m, p_player: me });
      if (error) throw error;
      toast('🎽 You\'ve got the bibs');
      await refresh();
    });
  },
  async 'bibs-undo'(el) {
    await busy(el, async () => {
      const { error } = await sb.rpc('set_bibs', { p_match: el.dataset.m, p_player: null });
      if (error) throw error;
      toast('Untick: nobody has the bibs for this game');
      await refresh();
    });
  },
  async 'screamer-remove'(el) {
    const mid = el.dataset.m, st = (ui.gaw[mid] ||= { award: 'screamer', pick: null });
    const a = GAME_AWARDS.find((x) => x.key === st.award) || GAME_AWARDS[0];
    await busy(el, async () => {
      const { error } = await sb.rpc('set_match_award', { p_match: mid, p_award: a.key, p_player: null });
      if (error) throw error;
      st.pick = null;
      toast(`${a.name} removed`);
      await refresh();
    });
  },
  async 'cast-vote'(el) {
    const pid = ui.choice[el.dataset.m];
    if (!pid) return;
    if (!confirm('Cast your vote for ' + (player(pid)?.name || 'this player') + '? You can\'t change it afterwards.')) return;
    await busy(el, async () => {
      const { error } = await sb.rpc('cast_motm', { p_match: el.dataset.m, p_nominee: pid });
      if (error) throw error;
      delete ui.choice[el.dataset.m];
      toast('Vote recorded');
      await refresh();
      if (state.matches.find((x) => x.id === el.dataset.m)?.motm_closed) pushNotify('motm_result', el.dataset.m); // the last vote closed it
    });
  },
  async 'toggle-vote'(el) {
    const closed = el.dataset.closed === '1';
    if (closed && !confirm('Close voting and reveal the result?')) return;
    await busy(el, async () => {
      const { data, error } = await sb.from('matches').update({ motm_closed: closed }).eq('id', el.dataset.m).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Only the organiser who drew this game (or an admin) can change voting');
      if (closed) pushNotify('motm_result', el.dataset.m);
      await refresh();
    });
  },
  async 'delete-match'(el) {
    if (!confirm('Delete this game and everything recorded for it? This can\'t be undone.')) return;
    await busy(el, async () => {
      const { data, error } = await sb.from('matches').delete().eq('id', el.dataset.m).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('This game can no longer be deleted (only before the score is added, or by an admin)');
      await loadAll();
      toast('Game deleted');
      location.hash = '#/';
    });
  },
  sort(el) {
    const k = el.dataset.k;
    ui.sort = ui.sort.key === k ? { key: k, dir: -ui.sort.dir } : { key: k, dir: k === 'name' ? 1 : -1 };
    route(true);
  },

  async approve(el) { await adminUpdate(el, 'profiles', { is_approved: true }, 'Approved'); },
  async 'toggle-admin'(el) { await adminUpdate(el, 'profiles', { is_admin: el.dataset.v === '1' }, 'Updated'); },
  async revoke(el) {
    if (!confirm('Remove this person\'s access? Their past stats are kept.')) return;
    await adminUpdate(el, 'profiles', { is_approved: false, is_admin: false }, 'Access removed');
  },
  async 'toggle-active'(el) { await adminUpdate(el, 'players', { active: el.dataset.v === '1' }, 'Updated'); },
  async 'add-guest'(el) {
    const name = document.getElementById('guest-name').value.trim();
    if (!name) return toast('Enter a name', true);
    await busy(el, async () => {
      const { error } = await sb.from('players').insert({ name });
      if (error) throw error;
      toast('Player added');
      await refresh();
    });
  },
};

async function adminUpdate(el, table, patch, okMsg) {
  await busy(el, async () => {
    const { error } = await sb.from(table).update(patch).eq('id', el.dataset.id);
    if (error) throw error;
    toast(okMsg);
    await refresh();
  });
}

const forms = {
  async award(f) {
    const id = f.dataset.id || null;
    const a = id ? awardList().find((x) => x.id === id) : null;
    const v = (k) => f.querySelector(k).value.trim();
    const name = v('#aw-name'), icon = v('#aw-icon') || '🏆';
    if (!name) return toast('Give the award a name', true);
    const min = Math.max(0, Math.min(50, parseInt(v('#aw-min'), 10) || 0));
    await busy(f.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.rpc('save_award', { p_id: id, p_name: name, p_icon: icon, p_description: v('#aw-desc'), p_measure: v('#aw-measure'),
        p_direction: v('#aw-dir'), p_min_games: min, p_min_value: a ? a.min_value : null, p_enabled: a ? a.enabled : true });
      if (error) throw error;
      ui.awardEdit = null;
      toast(id ? 'Award saved' : `${name} added`);
      await refresh();
    });
  },
  async 'send-link'(f) {
    const email = f.querySelector('input[type=email]').value.trim();
    if (!email) return;
    await busy(f.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw new Error(/rate limit/i.test(error.message) ? 'Too many emails sent recently. Wait a few minutes and try again.' : error.message);
      ui.loginEmail = email;
      showCheckEmail(email);
    });
  },
  async verify(f) {
    const token = f.querySelector('#login-code').value.replace(/\s/g, '');
    if (!token) return toast('Enter the code from the email', true);
    await busy(f.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.auth.verifyOtp({ email: ui.loginEmail, token, type: 'email' });
      if (error) throw new Error('That code didn\'t work. Check it, or go back and request a new one.');
    });
  },
  async name(f) {
    const name = f.querySelector('#my-name').value.trim();
    if (!name) return toast('Enter your name', true);
    await busy(f.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.rpc('set_my_name', { p_name: name });
      if (error) throw error;
      const { data: check, error: chkErr } = await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle();
      if (chkErr) throw chkErr;
      if (!check || !check.name_confirmed) throw new Error('Your name did not save. Please try again, and tell the admin if it keeps happening.');
      state.enteredFor = null;
      await enter(state.session);
    });
  },
  async rename(f) {
    const name = f.querySelector('#my-name').value.trim();
    if (!name) return toast('Enter your name', true);
    await busy(f.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.rpc('set_my_name', { p_name: name });
      if (error) throw error;
      const { data } = await sb.from('profiles').select('*').eq('id', state.session.user.id).single();
      if (data) state.profile = data;
      toast('Name saved');
      renderShell();
      await refresh();
    });
  },
};
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('form[data-form]');
  if (!f) return;
  e.preventDefault();
  forms[f.dataset.form]?.(f);
});
// remember which Admin sections are open (the toggle event doesn't bubble, so listen in the capture phase)
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d.matches?.('details[data-month]')) { ui.months.set(d.dataset.month, d.open); return; }
  if (d.matches?.('details[data-mfold]')) { ui.mfold.set(d.dataset.mfold, d.open); return; }
  if (!d.matches?.('details[data-fold]')) return;
  d.open ? ui.fold.add(d.dataset.fold) : ui.fold.delete(d.dataset.fold);
}, true);
// a game's box you're working in stays open, even once its "to do" is done (runs before the action redraws the page)
document.addEventListener('click', (e) => {
  const d = e.target.closest?.('details[data-mfold]');
  if (d && d.open && !e.target.closest('summary')) ui.mfold.set(d.dataset.mfold, true);
}, true);
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && actions[el.dataset.act]) actions[el.dataset.act](el, e);
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset?.bdgText && ui.bdg.team) { // letters on a badge
    const ed = ui.bdg.team; ed.badge.t = t.value.toUpperCase().slice(0, 3); ed.auto = false;
    const p = document.getElementById('team-prev'); if (p) p.innerHTML = teamPreview(ed);
    return;
  }
  if (t.dataset && 'teamName' in t.dataset && ui.bdg.team) { // a saved team's name: its letters follow until you change them
    const ed = ui.bdg.team; ed.name = t.value;
    if (ed.auto && !ed.badge.e) { ed.badge.t = initials(t.value).replace('?', '').slice(0, 3); const i = document.querySelector('[data-bdg-text="team"]'); if (i) i.value = ed.badge.t; }
    const p = document.getElementById('team-prev'); if (p) p.innerHTML = teamPreview(ed);
    return;
  }
  if (!t.dataset?.teamname) return;
  const st = ui.style[t.dataset.ctx];
  if (!st) return;
  st[t.dataset.teamname].name = t.value;
  if (t.dataset.ctx === 'draft') { // keep the pitch preview's name tag in step while typing
    document.querySelectorAll?.(`.half.${t.dataset.teamname} .team-tag .tt-name`)?.forEach((el) => { el.textContent = tName(st, t.dataset.teamname); });
  }
});
// Update only the parts of the New game page that depend on the selection, so a tap never
// rebuilds the chips, wipes a typed guest name or drops keyboard focus.
function swapFromView(sels) {
  const tpl = document.createElement('template');
  tpl.innerHTML = viewNew();
  for (const sel of sels) {
    const a = document.querySelector(sel), b = tpl.content.querySelector(sel);
    if (a && b) a.replaceWith(b);
  }
}
// Shrink a chosen picture to a 160x160 centred square JPEG (about 6-12 KB).
async function shrinkPhoto(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
  const w = bmp.width, h = bmp.height, side = Math.min(w, h), SIZE = 160;
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  c.getContext('2d').drawImage(bmp, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new Error('Could not read that picture');
  return blob;
}
async function savePhoto(file) {
  const uid = state.session.user.id;
  try {
    toast('Saving photo…');
    const blob = await shrinkPhoto(file);
    const path = `${uid}/avatar.jpg`;
    const up = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
    if (up.error) throw up.error;
    const url = `${sb.storage.from('avatars').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error } = await sb.rpc('set_my_avatar', { p_url: url });
    if (error) throw error;
    const { data } = await sb.from('profiles').select('*').eq('id', uid).single();
    if (data) state.profile = data;
    toast('Photo saved');
    renderShell();
    await refresh();
  } catch (err) {
    toast(/not found|function|bucket|policy/i.test(err.message || '') ? 'Photos need the one-off database update first (see README)' : (err.message || 'Could not save photo'), true);
  }
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'photo-file' && t.files?.[0]) { const f = t.files[0]; t.value = ''; savePhoto(f); return; }
  if (t.id === 'draft-date') ui.draft.date = t.value;
  if (t.dataset?.pick) {
    const d = ui.draft, id = t.dataset.pick;
    if (t.checked) d.selected.add(id);
    else {
      d.selected.delete(id);
      d.rulePick.delete(id);
      const before = d.rules.together.length + d.rules.apart.length;
      d.rules.together = d.rules.together.map((g) => g.filter((x) => x !== id)).filter((g) => g.length > 1);
      d.rules.apart = d.rules.apart.filter((g) => !g.includes(id));
      if (before !== d.rules.together.length + d.rules.apart.length) toast(`Removed rules involving ${pname(id)}`);
    }
    d.teams = null;
    if (!document.getElementById('draw-wrap')) route(true);
    else {
      const cnt = document.querySelector('.count'), need = d.format * 2;
      if (cnt) {
        cnt.textContent = `${d.selected.size} of ${need}`;
        cnt.className = `count ${d.selected.size === need ? 'ok' : d.selected.size > need ? 'over' : ''}`;
      }
      swapFromView(['#pick-hint', '#rules-wrap', '#draw-wrap']);
    }
  }
  if (t.dataset?.rulepick) {
    const set = ui.draft.rulePick;
    t.checked ? set.add(t.dataset.rulepick) : set.delete(t.dataset.rulepick);
    swapFromView(['#rule-hint', '[data-act="add-rule"]']);
  }
});

boot();
