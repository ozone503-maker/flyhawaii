// Jungle Smuggler trade screens: deal panel at any trading spot, pop the trunk, stash at FlashTown.
import * as TR from './trade.js';
import { say } from './data/dialog.js';
import { buildGraph, route, makeRunner, stepRunner } from './rivals.js';

const $ = id => document.getElementById(id);
const CSS = `
#dealBtn{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(26% + 70px);z-index:7;border:2px solid #fde68a;border-radius:999px;padding:12px 26px;font-weight:900;font-size:16px;letter-spacing:.06em;color:#1a1204;background:linear-gradient(135deg,#fde68a,#f59e0b);box-shadow:0 0 22px rgba(251,191,36,.6),0 8px 20px rgba(0,0,0,.6);white-space:nowrap}
#trunkBtn{border-color:rgba(251,191,36,.6)!important;color:#fde68a!important}
#tradeSheet{position:absolute;inset:0;z-index:30;background:rgba(4,8,4,.72);display:flex;align-items:flex-end;justify-content:center}
#tradeSheet[hidden]{display:none}
#tradeSheet .sheet{width:100%;max-width:720px;max-height:88%;overflow:auto;background:linear-gradient(180deg,#141c12,#0a0f08);border-top:3px solid #fbbf24;border-radius:18px 18px 0 0;padding:12px 12px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -10px 30px rgba(0,0,0,.6);touch-action:pan-y}
#tradeSheet .top{display:flex;align-items:center;gap:10px;margin-bottom:8px}
#tradeSheet .face{width:56px;height:56px;border-radius:12px;background:#22301e center bottom/contain no-repeat;flex:none;display:flex;align-items:center;justify-content:center;font:900 26px system-ui;color:#10170f}
#tradeSheet .who{flex:1;min-width:0}
#tradeSheet .who b{display:block;font-size:17px;font-weight:900}
#tradeSheet .who span{font-size:11px;color:#a8a28f;font-weight:700}
#tradeSheet .x{border:1px solid rgba(255,255,255,.3);background:#0006;color:#e8e2cf;border-radius:999px;padding:8px 14px;font-weight:900;font-size:13px}
#tradeSheet .money{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 10px}
#tradeSheet .money .pill{font-size:11px}
#tradeSheet h3{font-size:11px;letter-spacing:.18em;color:#86efac;margin:10px 2px 6px;font-weight:900}
#tradeSheet .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
#tradeSheet .empty{font-size:12px;color:#a8a28f;padding:6px 2px}
.icard{background:#f6f1e1;color:#1d1a12;border-radius:10px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.5);display:flex;flex-direction:column}
.icard .band{font-size:9px;font-weight:900;letter-spacing:.14em;color:#10170f;padding:3px 8px}
.icard .body{display:flex;gap:8px;padding:6px 8px 2px;align-items:center}
.icard .ic{width:40px;height:40px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:24px;box-shadow:inset 0 -3px 0 rgba(0,0,0,.18)}
.icard .nm{font-weight:900;font-size:14px;line-height:1.1}
.icard .qty{font-size:11px;font-weight:800;color:#6b6450}
.icard .bl{font-size:10.5px;line-height:1.25;color:#4a4536;padding:2px 8px 4px;min-height:28px}
.icard .pr{display:flex;align-items:center;justify-content:space-between;padding:4px 8px;border-top:1px dashed #cfc6aa;font-weight:900;font-size:14px}
.icard .pr i{font-style:normal;font-size:11px;margin-left:4px}
.icard .up{color:#15803d}.icard .dn{color:#b91c1c}
.icard .acts{display:flex;gap:6px;padding:0 8px 8px}
.icard button{flex:1;border:0;border-radius:8px;padding:8px 4px;font-weight:900;font-size:12px;color:#fff;background:#15803d}
.icard button.sell{background:#b45309}.icard button:disabled{opacity:.4}
#tradeSheet .stash{display:flex;gap:6px;flex-wrap:wrap}
#tradeSheet .stash button{flex:1;min-width:90px;border:1px solid #fbbf24;background:#2a2108;color:#fde68a;border-radius:10px;padding:10px 6px;font-weight:900;font-size:12px}
#feedBtn{border-color:rgba(96,165,250,.7)!important;color:#bfdbfe!important;position:relative}
#feedBtn em{position:absolute;top:-6px;right:-6px;background:#ef4444;color:#fff;border-radius:999px;font-style:normal;font-size:10px;min-width:18px;height:18px;line-height:18px;text-align:center;padding:0 4px}
#feedToast{position:absolute;left:10px;right:10px;top:calc(max(8px,env(safe-area-inset-top)) + 118px);z-index:8;display:flex;justify-content:center;pointer-events:none;transition:opacity .4s,transform .4s}
#feedToast.off{opacity:0;transform:translateY(-12px)}
#feedToast div{pointer-events:auto;max-width:420px;background:#f0f4ff;color:#111827;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.55);padding:8px 10px;display:flex;gap:8px;align-items:center;font-size:12.5px;font-weight:700;line-height:1.25;border-left:5px solid #1877f2}
.post{background:#f0f4ff;color:#111827;border-radius:12px;padding:9px 10px;margin-bottom:8px;display:flex;gap:9px;align-items:flex-start;box-shadow:0 3px 10px rgba(0,0,0,.4)}
.post .av,#feedToast .av{width:38px;height:38px;border-radius:50%;flex:none;background:#cbd5e1 center top/cover no-repeat;display:flex;align-items:center;justify-content:center;font:900 16px system-ui;color:#10170f}
.post .tx{flex:1;min-width:0;font-size:13px;line-height:1.3}
.post .tx b{display:block;font-size:12px;color:#1d4ed8}
.post .tx small{display:block;color:#64748b;font-weight:700;font-size:11px;margin-top:2px}
.post .tag{display:inline-block;font-size:9px;font-weight:900;letter-spacing:.12em;border-radius:4px;padding:1px 5px;margin-right:4px;color:#fff}
.post button{border:0;border-radius:8px;background:#1877f2;color:#fff;font-weight:900;font-size:12px;padding:8px 10px;flex:none}
.post.old{opacity:.45}
.said{font-size:14px;font-weight:700;color:#fde68a;margin:2px 2px 8px;font-style:italic}
.icard .hot{font-size:9px;font-weight:900;letter-spacing:.1em;color:#fff;background:#dc2626;border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:middle}
#tradeMsg{min-height:16px;font-size:12px;font-weight:800;color:#fca5a5;margin:4px 2px}
`;

export function initTrade(ctx) {
  const { W, S, getT, ipo, save, beep, CREWK, crewImg, setPaint } = ctx, ev = (k, a) => ctx.onEvent && ctx.onEvent(k, a);
  // crew you haven't met yet in the story stay out of the deals and the group posts
  const known = s => !s.who || !ctx.known || ctx.known(s.who);
  if (S.paint && setPaint) setPaint(S.paint);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const SPOTS = TR.buildSpots(W), SPOT = Object.fromEntries(SPOTS.map(s => [s.id, s]));
  const NB_BY_GATE = Object.fromEntries(SPOTS.filter(s => s.gate).map(s => [s.gate, s]));
  // Restore spot stock from the save so a sold-out stand stays sold out for a bit.
  if (S.spotStock) for (const id in S.spotStock) if (SPOT[id]) Object.assign(SPOT[id].stock, S.spotStock[id]);

  const deal = document.createElement('button'); deal.id = 'dealBtn'; deal.hidden = true; $('wrap').appendChild(deal);
  const tb = document.createElement('button'); tb.id = 'trunkBtn'; tb.textContent = 'POP THE TRUNK';
  $('road').parentNode.insertBefore(tb, $('road'));
  const fb = document.createElement('button'); fb.id = 'feedBtn'; fb.innerHTML = 'EDEN ROC GROUP<em hidden>0</em>';
  $('road').parentNode.insertBefore(fb, $('road'));
  const toast = document.createElement('div'); toast.id = 'feedToast'; toast.className = 'off'; $('wrap').appendChild(toast);
  const sheet = document.createElement('div'); sheet.id = 'tradeSheet'; sheet.hidden = true;
  sheet.innerHTML = '<div class="sheet"></div>'; $('wrap').appendChild(sheet);
  const box = sheet.firstChild;
  ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove'].forEach(ev => sheet.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  sheet.addEventListener('click', e => { if (e.target === sheet) close(); });

  let near = null, open = null, msg = '', refreshT = 0, target = null, unread = 0, toastT = 0;
  const POSTS = [], rnd = (() => { let k = 1 + Math.floor(Math.random() * 1e6); return () => (k = (k * 16807) % 2147483647) / 2147483647; })();
  let nextPost = 25, G = null;
  const t = () => S.time;

  function trend(now, before) { return now > before ? '<i class="up">▲</i>' : now < before ? '<i class="dn">▼</i>' : ''; }
  function card(id, { price, prev, qty, acts, hot }) {
    const it = TR.ITEM[id], k = TR.KINDS[it.kind];
    return `<div class="icard"><div class="band" style="background:${k.col}">${k.label}</div>
      <div class="body"><div class="ic" style="background:${it.col}">${it.icon}</div><div><div class="nm">${it.name}</div>${qty != null ? `<div class="qty">${qty}</div>` : ''}</div></div>
      <div class="bl">${it.blurb}</div>
      <div class="pr"><span>${price} ${TR.per(id)}${trend(price, prev)}${hot ? `<span class="hot">${hot}</span>` : ''}</span></div>
      ${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
  }
  function face(s) {
    if (!s.who) return `<div class="face" style="background-color:#fbbf24">${s.kind === 'stand' ? '🧺' : '🏠'}</div>`;
    const c = CREWK[s.who], im = crewImg[s.who], ok = im && im.complete && im.naturalWidth;
    return ok ? `<div class="face" style="background-color:${c.color};background-image:url(${im.src})"></div>` : `<div class="face" style="background-color:${c.color}">${c.name[0]}</div>`;
  }
  function avatar(p) {
    const im = p.whoId && crewImg[p.whoId], ok = im && im.complete && im.naturalWidth, c = p.whoId && CREWK[p.whoId];
    return ok ? `<div class="av" style="background-color:${c.color};background-image:url(${im.src})"></div>` : `<div class="av" style="background-color:${c ? c.color : '#fbbf24'}">${p.who[0]}</div>`;
  }
  function left(p, now) { const s = Math.max(0, Math.round(p.until - now)); return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left` : 'gone'; }
  function post(p, k, now) {
    const live = p.until > now && !p.taken, it = TR.ITEM[p.item];
    return `<div class="post ${live ? '' : 'old'}">${avatar(p)}<div class="tx"><b>${p.who.replace("'s place", '')}</b><span class="tag" style="background:${p.kind === 'special' ? '#16a34a' : '#dc2626'}">${p.kind === 'special' ? 'SPECIAL' : 'WANTED'}</span>${it.icon} ${p.text}<small>${p.taken ? (p.taken === 'you' ? 'You got it' : 'Gone. ' + CREWK[p.taken].name + ' got there first') : left(p, now)}${!p.taken && p.racers && p.racers.length ? ' · racing you: ' + p.racers.map(r => CREWK[r.who].name).join(', ') : ''}${live && p.sources && p.sources.length ? '<br>Get it at: ' + p.sources.map(id => SPOT[id].name.replace("'s place", "'s") + ' ' + TR.askPrice(SPOT[id], p.item, now)).join(' · ') : ''}${target && target.id === p.spot ? ' · on your map' : ''}</small></div>${live ? `<button data-a="go" data-k="${k}">MAP IT</button>` : ''}</div>`;
  }
  function moneyRow() {
    return `<div class="money"><div class="pill" style="color:#fde68a;border-color:#fbbf24">ON YOU ${Math.round(S.kdu)} KDU</div>
      <div class="pill" style="color:#86efac">STASH ${Math.round(S.stash)} KDU</div>
      <div class="pill">TRUNK ${TR.trunkCount(S.trunk)}/${TR.TRUNK_CAP}</div></div>`;
  }
  function render() {
    if (!open) return;
    const now = t();
    if (open === 'feed') {
      box.innerHTML = `<div class="top"><div class="face" style="background-color:#1877f2;color:#fff">f</div><div class="who"><b>Eden Roc Swap and Shop</b><span>Neighborhood group. Specials and wanted posts, short time only.</span></div><button class="x" data-a="close">CLOSE</button></div>
        ${POSTS.length ? POSTS.map((p, k) => post(p, k, now)).join('') : '<div class="empty">Quiet right now. Posts pop up every minute or two.</div>'}`;
      return;
    }
    if (open === 'trunk') {
      const ids = Object.keys(S.trunk).filter(i => S.trunk[i] > 0);
      let worth = 0; ids.forEach(i => worth += S.trunk[i] * TR.streetPrice(i, now));
      box.innerHTML = `<div class="top"><div class="face" style="background-color:#fbbf24">🛻</div><div class="who"><b>Your trunk</b><span>Street prices right now, about ${worth} KDU all in</span></div><button class="x" data-a="close">CLOSE</button></div>
        ${moneyRow()}<h3>IN THE BED</h3><div class="grid">${ids.length ? ids.map(i => card(i, { price: TR.streetPrice(i, now), prev: TR.streetPrice(i, now - 20), qty: TR.qtyTxt(i, S.trunk[i]) })).join('') : '<div class="empty">Empty. Pull up to a gate or a crew driveway and deal.</div>'}</div>
        <h3>EVERY CARD</h3><div class="grid">${TR.ITEMS.map(i => card(i.id, { price: TR.streetPrice(i.id, now), prev: TR.streetPrice(i.id, now - 20) })).join('')}</div>`;
    } else {
      const s = SPOT[open];
      const locked = i => stolenLock(s, now) && TR.isStolen(i);
      const sells = s.sells.map(i => card(i, { hot: s.special && s.special[i] && s.special[i].until > now ? 'SPECIAL' : '', price: TR.askPrice(s, i, now), prev: TR.askPrice(s, i, now - 20), qty: TR.qtyTxt(i, s.stock[i]).replace('× ', '') + ' in stock',
        acts: locked(i) ? `<button disabled>WIN IT FIRST</button>` : `<button data-a="buy" data-i="${i}" ${s.stock[i] > 0 ? '' : 'disabled'}>BUY ${TR.isStolen(i) && !TR.growsOwn(s) ? 'BACK' : '1'}</button>` })).join('');
      const hotS = i => s.special && s.special[i] && s.special[i].until > now ? 'SPECIAL' : '', hotW = i => s.want && s.want[i] && s.want[i].until > now ? 'WANTED' : '';
      const buys = TR.buysNow(s, now).map(i => card(i, { hot: hotW(i), price: TR.bidPrice(s, i, now), prev: TR.bidPrice(s, i, now - 20), qty: 'you have ' + TR.qtyTxt(i, S.trunk[i] || 0).replace('× ', ''),
        acts: `<button class="sell" data-a="sell" data-i="${i}" ${S.trunk[i] ? '' : 'disabled'}>SELL 1</button><button class="sell" data-a="sellall" data-i="${i}" ${S.trunk[i] ? '' : 'disabled'}>ALL</button>` })).join('');
      box.innerHTML = `<div class="top">${face(s)}<div class="who"><b>${s.name}</b><span>${s.op}</span></div><button class="x" data-a="close">CLOSE</button></div>
        ${said ? `<div class="said">"${said}"</div>` : ''}${moneyRow()}<div id="tradeMsg">${msg}</div>
        ${s.kind === 'crew' && s.who && s.who !== 'jessie' && ctx.riders ? (() => { const on = S.riders.includes(s.who), full = S.riders.length >= ctx.seats(); return `<h3>RIDE WITH YOU · ${S.riders.length + 1} IN YOUR TRUCK, ${ctx.seats() + 1} SEATS</h3><div class="stash"><button data-a="ride" ${!on && (full || mad(s.who)) ? 'disabled' : ''}>${on ? 'DROP ' + s.name.toUpperCase() + ' OFF' : mad(s.who) ? 'MAD AT YOU, WON\'T RIDE' : 'HIRE · ' + fee(s.who).fee + ' KDU + ' + fee(s.who).wage + ' A MINUTE'}</button></div>`; })() : ''}
        ${s.link ? `<h3>NEXT DOOR</h3><div class="stash"><button data-a="link">${s.link.label}</button></div>` : ''}
        ${s.fortune ? `<h3>FORTUNE</h3><div class="stash"><button data-a="fortune">READ MY CARDS 10 KDU</button></div>${fortuneText ? `<div class="empty" style="color:#e9d5ff;font-size:13px;line-height:1.35">${fortuneText}</div>` : ''}` : ''}
        ${s.paint ? `<h3>PAINT SHOP · 40 KDU</h3><div class="stash">${PAINTS.map(([n, c]) => `<button data-a="paint" data-c="${c}" style="background:${c};color:#111;border-color:#fff">${n}</button>`).join('')}</div>` : ''}
        ${s.garage ? `<h3>TIRES · ${S.trunk.tires ? 'you have ' + S.trunk.tires + ' in the trunk' : TR.askPrice(s, 'tires', now) + ' KDU a tire'}</h3><div class="stash">${S.tyres.map((h, k) => `<button data-a="tire" data-k="${k}" ${h >= 99 ? 'disabled' : ''}>${TIRE_N[k]} ${tireHearts(h)}<br>NEW TIRE</button>`).join('')}</div>
        <h3>BODY WORK · CAR ${carHearts()}</h3><div class="stash"><button data-a="body" ${S.car >= 99 ? 'disabled' : ''}>FIX THE TRUCK ${bodyCost()} KDU</button></div>` : ''}
        ${s.stash ? `<h3>SAFE HOUSE STASH</h3><div class="stash"><button data-a="stash">STASH ALL</button><button data-a="take" data-n="50">TAKE 50</button><button data-a="take" data-n="200">TAKE 200</button></div>` : ''}
        ${stolenLock(s, now) ? challengeHtml(s) : stolenHere(s) && s.markup > now ? '<h3>STOLEN FRUITY PUPPY STOCK</h3><div class="empty">Bad roll. They want half again for it.</div>' : ''}
        <h3>FOR SALE</h3><div class="grid">${sells || '<div class="empty">Nothing for sale here.</div>'}</div>
        <h3>WANTS TO BUY</h3><div class="grid">${buys || '<div class="empty">Not buying today.</div>'}</div>`;
    }
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    const a = b.dataset.a, i = b.dataset.i, s = SPOT[open]; msg = '';
    if (a === 'close') return close();
    if (a === 'go') { const p = POSTS[+b.dataset.k]; target = SPOT[p.spot]; ipo(`${target.name.replace("'s place", "'s")} stay on your map now. Go get um before da post pau.`); close(); return; }
    if (a === 'buy') { const r = TR.buy(S, s, i, t()); if (r) msg = r; else { ev('deal', { who: s.who, item: i }); if (TR.isStolen(i) && !TR.growsOwn(s)) ev('buyback', { item: i }); beep(880, .06, 'triangle', .05); said = say(s.who || 'neighbor', 'buy', rnd); for (const p of POSTS) if (p.kind === 'special' && p.spot === s.id && p.item === i && !p.taken) { if (p.racers && p.racers.length) ev('race-win', { who: p.racers[0].who, item: i }); p.taken = 'you'; p.racers = []; } } }
    if (a === 'sell') { const pr = TR.bidPrice(s, i, t()), r = TR.sell(S, s, i, t()); if (r) msg = r; else { if (s.who === 'ipo' && TR.isStolen(i)) ev('home', { item: i, n: 1 }); ev('deal', { who: s.who, item: i }); beep(1320, .06, 'triangle', .05); said = say(s.who || 'neighbor', 'sell', rnd); if (pr >= 60) ev('big-deal', { who: s.who, item: i, kdu: pr }); } }
    if (a === 'sellall') { let k = 0; while (S.trunk[i] > 0 && !TR.sell(S, s, i, t())) k++; if (k) { if (s.who === 'ipo' && TR.isStolen(i)) ev('home', { item: i, n: k }); ev('deal', { who: s.who, item: i }); beep(1320, .1, 'triangle', .06); said = say(s.who || 'neighbor', 'sell', rnd); } }
    if (a === 'link') { window.open(s.link.url, '_blank'); return; }
    if (a === 'chfight') { const sp = s; close(); ctx.challengeFight && ctx.challengeFight(sp, won => { if (won) { sp.cleared = t() + 240; ipo(`${sp.name.replace("'s place", '')} wipe da blood off an say, okay, you can buy um back.`); } }); return; }
    if (a === 'chroll') { const r = 1 + Math.floor(rnd() * 20), tot = r + S.riders.length, ok = tot >= 11; s.cleared = t() + 240; if (!ok) s.markup = t() + 240;
      ctx.dm && ctx.dm(`You roll ${r}${S.riders.length ? ' +' + S.riders.length + ' for your crew' : ''}. ${ok ? 'They believe you. Fair price.' : 'They smell how bad you need it. Half again on the stolen stock.'}`); ev('chroll', { ok }); }
    if (a === 'chgive') { const w = TR.wantFor(s, s.visit || 0); if (S.trunk[w]) { S.trunk[w]--; if (!S.trunk[w]) delete S.trunk[w]; s.cleared = t() + 240; ipo(`Dey take da ${TR.ITEM[w].name.toLowerCase()} an pull da Fruity Puppy stuff out from undah da tarp.`); } else msg = 'None in your trunk'; }
    if (a === 'chpay') { if (S.kdu < 30) msg = 'Not enough KDU on you'; else { S.kdu -= 30; s.cleared = t() + 240; ipo('30 KDU fo look da odda way. Now you can buy um back.'); } }
    if (a === 'ride') { const k = S.riders.indexOf(s.who); if (k >= 0) { S.riders.splice(k, 1); ipo(`${s.name} hop out. Shoots.`); } else if (S.riders.length >= ctx.seats()) msg = 'Truck stay full'; else if (mad(s.who)) msg = 'They\'re mad at you'; else if (S.kdu < fee(s.who).fee) msg = 'Not enough KDU on you'; else { const p = fee(s.who); S.kdu -= p.fee; S.riders.push(s.who); ctx.moodAdd && ctx.moodAdd(s.who, 1); ipo(`${s.name} jump in da back fo ${p.fee} KDU, an ${p.wage} a minute after dat. If get beef, dey get your back.`); } ev('ride', { who: s.who }); }
    if (a === 'fortune') { if (S.kdu < 10) msg = 'Not enough KDU on you'; else { S.kdu -= 10; fortuneText = TR.fortune(SPOTS, S, t(), rnd).join('<br>'); ipo('Dia shuffle da cards an look at you funny.'); } }
    if (a === 'paint') { if (S.kdu < 40) msg = 'Not enough KDU on you'; else { S.kdu -= 40; S.paint = b.dataset.c; setPaint && setPaint(S.paint); ipo('Vidu wen paint da truck. Looking sharp, brah.'); } }
    if (a === 'tire') { const k = +b.dataset.k;
      if (S.trunk.tires) { S.trunk.tires--; if (!S.trunk.tires) delete S.trunk.tires; S.tyres[k] = 100; ipo(`${s.name} put your tire on da ${TIRE_N[k].toLowerCase()}.`); }
      else { const c = TR.askPrice(s, 'tires', t()); if (S.kdu < c) msg = 'Not enough KDU on you'; else { S.kdu -= c; S.tyres[k] = 100; ipo(`New ${TIRE_N[k].toLowerCase()} tire on. Good fo go.`); } } }
    if (a === 'body') { const c = bodyCost(); if (S.kdu < c) msg = 'Not enough KDU on you'; else { S.kdu -= c; S.car = 100; ipo('Truck all fixed up. Try no smash um again.'); } }
    if (a === 'stash') { if (S.kdu >= 100) ev('stash', { kdu: S.kdu }); S.stash += S.kdu; S.kdu = 0; ipo('KDU stashed at FlashTown. Nobody can jack um from here.'); }
    if (a === 'take') { const n = Math.min(+b.dataset.n, S.stash); S.stash -= n; S.kdu += n; }
    S.walletPulse = .3; persist(); render();
  });
  const fee = id => ctx.price ? ctx.price(id) : { fee: 20, wage: 5 }, mad = id => ctx.standing && ctx.standing(id) === 'mad';
  const PAINTS = [['RUST', '#ffffff'], ['RED', '#e0605a'], ['OHIA', '#7fbf6a'], ['SKY', '#7fb6e8'], ['GOLD', '#f2cf63'], ['PINK', '#f49ac8'], ['BLACK', '#5a5a5a']];
  let fortuneText = '', said = '';
  const TIRE_N = ['FRONT L', 'FRONT R', 'BACK L', 'BACK R'];
  const tireHearts = h => { const n = Math.ceil(h / 25); return n <= 1 ? n + '💔' : n + '❤️'; };
  const carHearts = () => { let o = ''; for (let k = 0; k < 5; k++) o += S.car > k * 20 ? '❤️' : '🤍'; return o; };
  function bodyCost() { return Math.max(0, Math.ceil((100 - S.car) * 0.8)); }
  function persist() { S.spotStock = Object.fromEntries(SPOTS.map(s => [s.id, s.stock])); save(); }
  function show(id) { open = id; msg = ''; fortuneText = ''; const sp = SPOT[id]; if (sp && !(sp.cleared > t())) sp.visit = (sp.visit || 0) + 1;
    said = sp ? (stolenLock(sp, t()) && say(sp.who || 'neighbor', 'stolen', rnd)) || say(sp.who || 'neighbor', 'hi', rnd) : ''; sheet.hidden = false; render(); }
  // stolen Fruity Puppy stock turned up here: they want something before they sell it back
  function stolenHere(s) { return !TR.growsOwn(s) && s.sells.some(i => TR.isStolen(i) && s.stock[i] > 0); }
  function stolenLock(s, now) { return stolenHere(s) && !(s.cleared > now); }
  function challengeHtml(s) {
    // Jan 1: stolen-stock spots asked for a fight every time, so the first street was fight after fight. Early in a drive, or right after
    // a fight, they ask for a dice roll or a trade instead
    let k = TR.challengeFor(s, s.visit || 0); if (k === 'fight' && ctx.fightOK && !ctx.fightOK()) k = TR.h01(s.id, 'alt', s.visit || 0) < .5 ? 'roll' : 'want';
    const who = s.name.replace("'s place", ''), dare = say(s.who || 'neighbor', 'dare', rnd);
    const head = '<h3>STOLEN FRUITY PUPPY STOCK · THEY WANT SOMETHING FIRST</h3>';
    if (k === 'fight') return head + `<div class="empty">${dare ? '"' + dare + '" ' : ''}Beat ${who}'s crew and they sell it back.</div><div class="stash"><button data-a="chfight">FIGHT FOR IT</button><button data-a="chpay">PAY THEM OFF 30 KDU</button></div>`;
    if (k === 'roll') return head + `<div class="empty">${who} doesn't believe it's yours. The DM rolls a d20, plus 1 for every rider. Hit 11 for a fair price. Miss and they charge half again.</div><div class="stash"><button data-a="chroll">ROLL FOR IT</button><button data-a="chpay">PAY THEM OFF 30 KDU</button></div>`;
    const w = TR.wantFor(s, s.visit || 0), it = TR.ITEM[w];
    return head + `<div class="empty">${who} wants ${it.icon} ${it.name.toLowerCase()} before they talk. You have ${S.trunk[w] || 0}.</div><div class="stash"><button data-a="chgive" ${S.trunk[w] ? '' : 'disabled'}>HAND OVER 1</button><button data-a="chpay">PAY THEM OFF 30 KDU</button></div>`;
  }
  function close() { open = null; sheet.hidden = true; }
  deal.onclick = e => { e.stopPropagation(); if (!near) return; const n = near; if (ctx.beforeShow) ctx.beforeShow(n, () => show(n.id)); else show(n.id); };
  tb.onclick = e => { e.stopPropagation(); open === 'trunk' ? close() : show('trunk'); };
  fb.onclick = e => { e.stopPropagation(); if (open === 'feed') return close(); unread = 0; badge(); show('feed'); };
  toast.onclick = e => { e.stopPropagation(); unread = 0; badge(); show('feed'); };
  function stepRacers(dt) {
    const T = getT(), now = t();
    for (const p of POSTS) {
      if (!p.racers || !p.racers.length || p.taken || p.until < now) continue;
      const sp = SPOT[p.spot], hereMe = Math.hypot(T.x - sp.x, T.z - sp.z) < 16;
      for (const r of p.racers) {
        if (r.arrivedAt) continue;
        stepRunner(r, dt);
        if (!r.warned && Math.hypot(r.x - sp.x, r.z - sp.z) < 160) { r.warned = true; if (hereMe || (target && target.id === sp.id)) ipo(`${CREWK[r.who].name} almost to ${sp.name.replace("'s place", "'s")}. Hurry!`); }
        if (r.done) { r.arrivedAt = now; if (hereMe) ipo(`${CREWK[r.who].name} wen pull up. Grab um fast or you gotta scrap fo um.`); }
      }
      const first = p.racers.filter(r => r.arrivedAt).sort((a, b) => a.arrivedAt - b.arrivedAt)[0];
      if (first && now - first.arrivedAt > (hereMe ? 8 : 0)) {
        if (target && target.id === sp.id) ev('race-lose', { who: first.who, item: p.item });
        p.taken = first.who; sp.stock[p.item] = 0; if (sp.special) delete sp.special[p.item];
        if (target && target.id === sp.id) target = null;
        toast.innerHTML = `<div>${avatar(p)}<span><b style="color:#b91c1c">SOLD</b> ${TR.ITEM[p.item].name} at ${sp.name.replace("'s place", "'s")}. ${CREWK[first.who].name} got there first.</span></div>`; toast.className = ''; toastT = 5;
        if (open === 'feed' || open === sp.id) render();
      }
    }
  }
  // Places that light up on the map for a live WANTED post: where to buy, with today's price.
  function sources() { const out = [], now = t(); for (const p of POSTS) if (p.kind === 'want' && p.until > now && p.sources) for (const id of p.sources) out.push({ s: SPOT[id], price: TR.askPrice(SPOT[id], p.item, now), item: p.item }); return out; }
  function racers() { const out = []; for (const p of POSTS) if (p.racers && !p.taken && p.until > t()) for (const r of p.racers) if (!r.arrivedAt || t() - r.arrivedAt < 10) out.push(r); return out; }
  function badge() { const em = fb.querySelector('em'); em.hidden = !unread; em.textContent = unread; }
  function addPost() {
    const p = TR.makePost(SPOTS.filter(known), t(), rnd, (who, k) => say(who || 'neighbor', k, rnd)); POSTS.unshift(p); if (POSTS.length > 12) POSTS.pop();
    p.racers = [];
    if (p.kind === 'special') {
      G = G || buildGraph(W);
      const sp = SPOT[p.spot], pool = W.LANDMARKS.filter(l => l.kind === 'safe' && l.crew !== sp.who && l.crew !== 'jessie' && known({ who: l.crew }));
      const n = 1 + (rnd() < 0.45 ? 1 : 0);
      for (let k = 0; k < n && pool.length; k++) {
        const l = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        p.racers.push(makeRunner(l.crew, route(G, l.stop.x, l.stop.z, sp.x, sp.z), 10 + rnd() * 5));
      }
      if (p.racers.length) p.text += ' First come first serve.';
    }
    if (open !== 'feed') { unread++; badge(); }
    toast.innerHTML = `<div>${avatar(p)}<span><b style="color:#1d4ed8">${p.who.replace("'s place", '')}</b> ${p.text}</span></div>`; toast.className = ''; toastT = 6;
    beep(990, .07, 'sine', .05); setTimeout(() => beep(1320, .09, 'sine', .05), 90);
  }

  function update(dt, frame) {
    TR.tick(SPOTS, dt, t());
    if (S.mode === 'drive' && !ctx.noPosts) { nextPost -= dt; if (nextPost <= 0) { nextPost = 55 + rnd() * 50; addPost(); } }
    stepRacers(dt);
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) toast.className = 'off'; }
    if (target && near && near.id === target.id && Math.abs(getT().v) < 2.5) target = null;
    if (open) { refreshT += dt; if (refreshT > 1) { refreshT = 0; const sc = box.scrollTop; render(); box.scrollTop = sc; } }
    if (frame % 6) return;
    const T = getT(); let best = null, bd = 16;
    for (const s of SPOTS) { if (!known(s)) continue; if (Math.abs(s.x - T.x) > bd || Math.abs(s.z - T.z) > bd) continue; const d = Math.hypot(s.x - T.x, s.z - T.z); if (d < bd) { bd = d; best = s; } }
    const slow = Math.abs(T.v) < 2.5;
    if (best !== near) { near = best; if (near && !open && !ctx.noPosts) ipo(near.kind === 'crew' ? `${near.name}'s driveway. ${near.op}. Stop an deal.` : `${near.name}. Stop an see wat dey get.`); }
    deal.hidden = !(near && slow) || !!open;
    if (near) deal.textContent = 'DEAL: ' + near.name.toUpperCase().replace("'S PLACE", '');
    if (open && open !== 'trunk' && (!near || near.id !== open)) close();
  }
  function wallet() { return `ON YOU ${Math.round(S.kdu)} KDU · STASH ${Math.round(S.stash)}`; }
  return { known, SPOTS, SPOT, NB_BY_GATE, POSTS, update, show, close, wallet, addPost, racers, sources, target: () => target, isOpen: () => !!open };
}
