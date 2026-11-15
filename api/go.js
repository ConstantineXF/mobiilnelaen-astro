// Выход к кредитору /go/<slug> (Vercel serverless, 15.11.2026). Был статической страницей без проверок.
// Правила сети:
//  1) роботы к партнёрской сети не уходят;
//  2) к кредитору уходит только эстонский IPv4 (оплата за клик у Creditstar); IPv6 и неизвестный адрес пропускаем —
//     лучше один сомнительный клик, чем потерянный эстонец;
//  3) Bondora и Ferratum — по переключателю сети (панель, Leadgid ⇄ Doaffiliate), остальные — ссылка оффера из Sanity;
//  4) клик отмечается на сервере сети (как просмотры в /api/n-c), браузер видит только этот домен.
import { EE_V4 } from './_ee-ipv4.js';

const RELAY_SECRET = 'n5r_4b9f1c7e2a83d6045e9c1b7f0a2d8e3c6b5a4f9d2e1c0b8a7f6e5d4c3b2a190';
const SANITY = 'https://nx0edyl5.api.sanity.io/v2025-08-11/data/query/production?query=';
const SWITCHED = ['bondora', 'ferratum'];
const BOT = /bot|crawl|spider|slurp|bing|yandex|baidu|duckduck|google|ahrefs|semrush|petal|bytespider|facebookexternal|preview|headless|python|curl|wget|httpclient|okhttp|java\/|scrapy|phantom|selenium|gpt|claude/i;

let offers = null, offersAt = 0, sw = null, swAt = 0;

const RANGES = EE_V4.map((c) => {
  const [n, b] = c.split('/'); const bits = +b;
  const x = n.split('.').reduce((a, o) => (a * 256) + (+o), 0);
  const size = 2 ** (32 - bits); const lo = x - (x % size);
  return [lo, lo + size - 1];
}).sort((a, b) => a[0] - b[0]);

function isEE(ip) {
  const p = ip.split('.'); if (p.length !== 4) return false;
  const x = p.reduce((a, o) => (a * 256) + (+o), 0);
  let lo = 0, hi = RANGES.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (x < RANGES[m][0]) hi = m - 1; else if (x > RANGES[m][1]) lo = m + 1; else return true; }
  return false;
}

function clientIp(req) {
  const h = req.headers;
  return String(h['cf-connecting-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || h['x-real-ip'] || '').trim();
}

async function offerUrl(slug) {
  if (!offers || Date.now() - offersAt > 10 * 60 * 1000) {
    const q = encodeURIComponent('*[_type == "loanOffer" && defined(slug.current)]{"slug": slug.current, "url": offerUrl}');
    const r = await fetch(SANITY + q, { signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    offers = Object.fromEntries((j.result || []).map((o) => [o.slug, o.url])); offersAt = Date.now();
  }
  return offers[slug] || '';
}

async function switchUrl(lender) {
  try {
    if (!sw || Date.now() - swAt > 60 * 60 * 1000) {
      const r = await fetch('https://itp.ee/cyberpanel/api-linksmap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rs: RELAY_SECRET }), signal: AbortSignal.timeout(4000) });
      const m = await r.json(); if (m && typeof m === 'object') { sw = m; swAt = Date.now(); }
    }
    const u = sw && sw[lender] && sw[lender].url; if (!u || !u.startsWith('https://')) return '';
    const p = u.includes('doafftracking') ? 'd_data1' : 'aff_sub';
    return u.includes(p + '=') ? u : u + (u.includes('?') ? '&' : '?') + p + '=mobiilnelaen';
  } catch { return ''; }
}

function page(res, status, et) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(status).send('<!doctype html><html lang="et"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mobiilnelaen.ee</title></head>'
    + '<body style="font:16px/1.5 Arial,sans-serif;max-width:460px;margin:80px auto;padding:0 16px"><p>' + et + '</p><p><a href="https://www.mobiilnelaen.ee/">Mobiilnelaen.ee</a></p></body></html>');
}

export default async function handler(req, res) {
  const slug = String(req.query.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  const ua = String(req.headers['user-agent'] || '');
  if (!slug) return res.redirect(302, '/');
  if (!ua || BOT.test(ua)) return page(res, 403, 'Not available to automated clients.');
  const ip = clientIp(req);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip) && !isEE(ip)) return page(res, 200, 'See on partnerlink. Ava pakkumiste võrdlus veebilehel.');

  let url = '';
  try { url = await offerUrl(slug); } catch { url = ''; }
  const lender = SWITCHED.find((l) => slug === l || slug.startsWith(l + '-'));
  if (lender) { const s = await switchUrl(lender); if (s) url = s; }
  if (!url || !/^https:\/\//.test(url)) return res.redirect(302, '/');

  try {
    await fetch('https://taotle.ee/api/n/collect', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ s: 'mobiilnelaen.ee', p: '/go/' + slug, k: 'click', ip, rs: RELAY_SECRET }), signal: AbortSignal.timeout(1500) });
  } catch { /* клик не мешает переходу */ }

  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
  return res.redirect(302, url);
}
