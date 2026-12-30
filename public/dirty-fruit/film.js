// Movie punch-ins: drop an .mp4 at one of these paths in art/video and the game plays it at the right moment.
// Nothing to register: the game checks which files exist when it starts and plays the ones it finds.
// Base videos play the first time you pull up to that character's place each session.
// Action shorts play on chases, rams, jacks, races and big deals (one at random when there are several takes).

import { BANTER } from './data/car.js';
export const BASE_IDS = ['jessie', 'ryan', 'erv', 'ipo', 'vidu', 'dirtyblakk', 'jeff', 'dia', 'maxwell', 'shockbot', 'tank', 'buffbro',
  'pilot', 'monkey', 'fonk', 'gavin', 'rich', 'mantis', '4waze', 'jay', 'nonna', 'dave', 'skippy', 'dinny'];
export const ACTIONS = ['intro', 'chase', 'ram', 'lost-them', 'jacked', 'ghosts', 'race-win', 'race-lose', 'big-deal', 'stash', 'wreck', 'dogs', 'market-news', 'fight', 'fight-win', 'fight-lose', 'hire', 'pothole', 'chapter-1', 'chapter-2', 'chapter-3', 'chapter-4', 'chapter-5'];
const TAKES = 3;
// cab scenes when two riders get into it: art/video/action/banter-ipo-erv.mp4 and so on
export const BANTER_KEYS = [...new Set(BANTER.map(([a, b]) => 'banter-' + a + '-' + b))];
// files from the first Grok video brief still count, under the key they fit
const OLD = {
  'action/intro': ['01-eden-roc-flyover-vertical.mp4'], 'base/jessie': ['02-flashtown-load-up-vertical.mp4'], 'base/ryan': ['03-rooster-island-vertical.mp4'],
  'base/ipo': ['04-ipo-fruity-puppy-kitchen-vertical.mp4'], 'base/erv': ['05-erv-thorny-toad-works-vertical.mp4'], 'base/monkey': ['06-monkey-jockey-garage-vertical.mp4'],
  'base/mantis': ['07-mantis-ship-yard-vertical.mp4'], 'base/dia': ['08-dia-fortune-vertical.mp4'], 'base/vidu': ['09-vidu-paint-shop-vertical.mp4'],
  'base/fonk': ['10-fonk-bomb-balm-vertical.mp4'], 'action/ram': ['11-ram-vertical.mp4'], 'action/ghosts': ['14-ghost-jackers-vertical.mp4'],
  'action/race-win': ['15-first-come-first-serve-vertical.mp4'], 'action/race-lose': ['15-first-come-first-serve-vertical.mp4'], 'base/dinny': ['16-dinny-general-store-vertical.mp4'],
  'base/tank': ['17-tank-goons-vertical.mp4'], 'action/stash': ['18-stash-safe-house-vertical.mp4'], 'base/nonna': ['19-nonna-kitchen-vertical.mp4'],
  'base/dave': ['20-dave-skippy-fish-vertical.mp4'], 'base/skippy': ['20-dave-skippy-fish-vertical.mp4'],
};
function candidates(key) {
  const out = [];
  if (key.startsWith('base/') || key.startsWith('action/banter-')) out.push(key + '.mp4');
  else for (let i = 1; i <= TAKES; i++) out.push(key + '-' + i + '.mp4');
  for (const f of OLD[key] || []) out.push(f);
  return out;
}

export function initFilm({ root = 'art/video/', onStart, onEnd } = {}) {
  const found = {};            // key -> [urls that exist]
  let probing = null;
  const css = document.createElement('style');
  css.textContent = `#film{position:absolute;inset:0;z-index:40;background:#000;display:flex;align-items:center;justify-content:center}#film[hidden]{display:none}
#film video{width:100%;height:100%;object-fit:contain;background:#000}
#film .cap{position:absolute;left:0;right:0;bottom:max(70px,calc(env(safe-area-inset-bottom) + 60px));text-align:center;font:900 22px Impact,system-ui;letter-spacing:.08em;color:#fde68a;text-shadow:0 3px 14px #000;pointer-events:none}
#film .cap small{display:block;font:800 12px system-ui;letter-spacing:.14em;color:#e8e2cf;margin-top:4px}
#film button{position:absolute;right:14px;top:max(14px,env(safe-area-inset-top));border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.55);color:#fff;border-radius:999px;padding:8px 14px;font:900 12px system-ui;letter-spacing:.1em}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'film'; box.hidden = true;
  box.innerHTML = '<video playsinline preload="auto"></video><div class="cap"></div><button>SKIP ›</button>';
  (document.getElementById('wrap') || document.body).appendChild(box);
  const vid = box.querySelector('video'), cap = box.querySelector('.cap'), skip = box.querySelector('button');
  ['pointerdown', 'pointerup', 'touchstart', 'click'].forEach(ev => box.addEventListener(ev, e => e.stopPropagation()));
  let done = null, playing = false;
  function finish() {
    if (!playing) return; playing = false; vid.pause(); vid.removeAttribute('src'); vid.load(); box.hidden = true;
    onEnd && onEnd(); const d = done; done = null; d && d();
  }
  skip.onclick = finish; vid.onended = finish; vid.onerror = finish;

  async function exists(url) {
    try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); return r.ok && !/text\/html/.test(r.headers.get('content-type') || ''); } catch (e) { return false; }
  }
  // check every slot once, a few at a time, in the background
  function probe() {
    if (probing) return probing;
    const keys = [...BASE_IDS.map(id => 'base/' + id), ...ACTIONS.map(a => 'action/' + a), ...BANTER_KEYS.map(a => 'action/' + a)];
    const jobs = []; for (const k of keys) for (const f of candidates(k)) jobs.push([k, f]);
    let i = 0;
    const worker = async () => { while (i < jobs.length) { const [k, f] = jobs[i++]; if (await exists(root + f)) (found[k] = found[k] || []).push(root + f); } };
    probing = Promise.all([worker(), worker(), worker()]);
    return probing;
  }
  function has(key) { return !!(found[key] && found[key].length); }
  // play the video for key; calls then() when it ends, is skipped, or right away if there's no video for it
  function play(key, title, sub, then) {
    const list = found[key];
    if (!list || !list.length || playing) { then && then(); return false; }
    playing = true; done = then || null;
    vid.src = list[Math.floor(Math.random() * list.length)];
    cap.innerHTML = title ? title + (sub ? '<small>' + sub + '</small>' : '') : '';
    box.hidden = false; onStart && onStart();
    const p = vid.play(); if (p && p.catch) p.catch(() => { vid.muted = true; vid.play().catch(finish); });
    return true;
  }
  return { probe, has, play, isPlaying: () => playing, found };
}
