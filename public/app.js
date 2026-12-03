/* KOINPAY — Pay Anything with Solana
 * Demo: Long Tail hackathon (CoinGecko API × Solana)
 * Data merchant & bukti pembayaran disimpan di localStorage browser ini (demo).
 */
'use strict';

const CG_API = 'https://pro-api.coingecko.com/api/v3';
const CG_KEY = 'CG-rmYmbqvSjAGFaXbLzhwNcbzz';
const PRIVY_APP_ID = 'cmx84338m00rc0gi9j8xoqtll'; // App ID client-side (bukan secret!)
const DEFAULT_RPC = 'https://api.mainnet-beta.solana.com';

const NETS = {
  devnet:  { rpc: 'https://api.devnet.solana.com',      usdc: '4zMMC9sah5RtxfhYUbqtu4khbEfGoYqG4mGZLndQPRr', label: 'Devnet (testnet — transaksi nyata, tanpa dana asli)' },
  mainnet: { rpc: 'https://api.mainnet-beta.solana.com', usdc: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', label: 'Mainnet-beta (transaksi asli)' },
};
const netOf = cfg => NETS[(cfg && cfg.network) || 'devnet'];

const KNOWN_TOKENS = {
  SOL:  { label: 'SOL — Solana',                coin: 'solana',    mint: null },
  USDC: { label: 'USDC — USD Coin',             coin: 'usd-coin',  mint: 'DYNAMIC_USDC' },
  USDT: { label: 'USDT — Tether USD (SPL)',     coin: 'tether',    mint: 'Es9vMFrzaCERmKfrFQ3EaP3aw8FMbNt4xdKqZvwFiKS' },
  JUP:  { label: 'JUP — Jupiter',               coin: 'jupiter-exchange-solana', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  BONK: { label: 'BONK — Bonk',                 coin: 'bonk',      mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
};

/* ---------- utils ---------- */
const $ = (sel, el) => (el || document).querySelector(sel);
const fmtIDR = n => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

/* ---- mata uang tampilan (auto-detect region via bahasa) — dasar harga tetap IDR ---- */
const CURRENCIES = {
  id: { code: 'IDR', locale: 'id-ID' },
  en: { code: 'USD', locale: 'en-US' },
  zh: { code: 'CNY', locale: 'zh-CN' },
  ko: { code: 'KRW', locale: 'ko-KR' },
  ja: { code: 'JPY', locale: 'ja-JP' },
  de: { code: 'EUR', locale: 'de-DE' },
};
let FX = (() => { try { const c = JSON.parse(localStorage.getItem('koinpay_fx')); return (c && Date.now() - c.t < 5 * 60 * 1000) ? c.v : null; } catch { return null; } })();
async function ensureFx() {
  try {
    const d = await cgFetch('/simple/price', { ids: 'usd-coin', vs_currencies: 'idr,usd,krw,jpy,eur,cny' });
    FX = d['usd-coin'];
    localStorage.setItem('koinpay_fx', JSON.stringify({ t: Date.now(), v: FX }));
    navigate(); // render ulang dengan kurs terbaru
  } catch { /* fallback tetap IDR */ }
}
function fmtPrice(idr) {
  const c = CURRENCIES[LANG] || CURRENCIES.en;
  if (c.code === 'IDR') return fmtIDR(idr);
  const rate = FX && FX[c.code.toLowerCase()];
  if (!rate || !FX?.idr) return fmtIDR(idr);
  const v = idr / FX.idr * rate;
  const frac = v >= 1000 ? 0 : v >= 1 ? 2 : 4;
  return new Intl.NumberFormat(c.locale, { style: 'currency', currency: c.code, maximumFractionDigits: frac }).format(v);
}
function curBadge() { return t('cur.badge', { cur: (CURRENCIES[LANG] || CURRENCIES.en).code }); }
const fmtNum = (n, d) => n.toLocaleString('id-ID', { maximumFractionDigits: d ?? 9 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58Encode(bytes) {
  let num = BigInt('0x' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''));
  let out = '';
  while (num > 0n) { out = B58_ALPHABET[Number(num % 58n)] + out; num /= 58n; }
  for (const b of bytes) { if (b === 0) out = '1' + out; else break; }
  return out;
}
function randomReference() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base58Encode(bytes);
}
function shortAddr(a, n = 6) { return a && a.length > n * 2 ? a.slice(0, n) + '…' + a.slice(-n) : (a || ''); }

/* ---------- store ---------- */
const store = {
  get cfg() { try { return JSON.parse(localStorage.getItem('koinpay_cfg')) || {}; } catch { return {}; } },
  set cfg(v) { localStorage.setItem('koinpay_cfg', JSON.stringify(v)); },
  get items() { try { return JSON.parse(localStorage.getItem('koinpay_items')) || []; } catch { return []; } },
  set items(v) { localStorage.setItem('koinpay_items', JSON.stringify(v)); },
  get proofs() { try { return JSON.parse(localStorage.getItem('koinpay_proofs')) || []; } catch { return []; } },
  set proofs(v) { localStorage.setItem('koinpay_proofs', JSON.stringify(v)); },
};

/* ---------- routing ---------- */
const routes = { home: renderHome, merchant: renderMerchant, checkout: renderCheckout, proofs: renderProofs };
function navigate() {
  const hash = (location.hash || '#/').replace('#/', '') || 'home';
  const name = routes[hash] ? hash : 'home';
  document.querySelectorAll('.navlinks a').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  $('#navHome').textContent = t('nav.home');
  $('#navMerchant').textContent = t('nav.merchant');
  $('#navCheckout').textContent = t('nav.checkout');
  $('#navProofs').textContent = t('nav.proofs');
  $('#footerText').textContent = t('footer');
  $('#langBox').innerHTML = langSelectHTML();
  bindLangSelect();
  routes[name]();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', navigate);

/* ================= HOME ================= */
function renderHome() {
  $('#app').innerHTML = `
  <div class="hero">
    <span class="tag info">${t('home.tag')}</span>
    <h1>${t('home.h1')}</h1>
    <p class="sub">${t('home.sub')}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:20px 0 8px">
      <a class="btn" href="#/merchant">${t('home.cta1')}</a>
      <a class="btn secondary" href="#/checkout">${t('home.cta2')}</a>
    </div>
  </div>
  <div class="card">
    <h2>${t('auth.title')}</h2>
    <div id="authBody"></div>
  </div>
  <div class="grid2">
    <div class="card">
      <h2>${t('qs.title')}</h2>
      <ol style="margin:8px 0 0 18px;font-size:.92rem">
        <li>${t('qs.1')}</li>
        <li>${t('qs.2')}</li>
        <li>${t('qs.3')}</li>
        <li>${t('qs.4')}</li>
      </ol>
    </div>
    <div class="card">
      <h2>${t('why.title')}</h2>
      <p style="font-size:.92rem;margin-top:8px">${t('why.1')}</p>
      <p style="font-size:.92rem;margin-top:8px">${t('why.2')}</p>
      <p style="font-size:.92rem;margin-top:8px">${t('why.3')}</p>
    </div>
  </div>
  <div class="flow">
    ${[1, 2, 3, 4, 5].map(i => `<div class="step"><div><div class="n">STEP ${i}</div><strong>${t('flow.' + i + '.t')}</strong><div class="sub" style="margin:4px 0 0">${t('flow.' + i + '.d')}</div></div></div>`).join('')}
  </div>
  <div class="card">
    <h2>${t('tok.title')}</h2>
    <div>
      ${Object.entries(KNOWN_TOKENS).map(([k, tt]) => `<span class="tokenpill"><b style="color:var(--accent)">${k}</b> ${esc(tt.label.split('—')[1] || '')}</span>`).join('')}
      <span class="tokenpill"><b style="color:#c9a6ff">${t('tok.custom')}</b> ${t('tok.custom.d')}</span>
    </div>
    <p class="refreshinfo">${t('tok.note')}</p>
  </div>`;
  renderAuth();
}

/* ================= MERCHANT ================= */
function renderMerchant() {
  const cfg = store.cfg;
  const items = store.items;
  $('#app').innerHTML = `
  <h1>${t('merchant.h1')}</h1>
  <p class="sub">${t('merchant.sub')}</p>
  <div class="grid2">
    <div class="card">
      <h2>${t('mset.title')}</h2>
      <label>${t('m.name')}</label>
      <input id="cfgName" value="${esc(cfg.name || '')}" placeholder="Toko Kopi Bahagia">
      <label>${t('m.wallet')}</label>
      <input id="cfgWallet" class="mono" value="${esc(cfg.wallet || '')}" placeholder="Contoh: 4LrwqLXR3YR5G5QWQJfdWHRYdxZ9MqwABXPX1nSP7pFN">
      <label>${t('m.rpc')}</label>
      <input id="cfgRpc" class="mono" value="${esc(cfg.rpc || '')}" placeholder="${t('m.rpc.ph')}">
      <label>${t('m.privy')}</label>
      <input id="cfgPrivy" class="mono" value="${esc(cfg.privyAppId || '')}" placeholder="clxxxxxxxxxxxxxxxxxxxxxxx">
      <label>${t('m.network')}</label>
      <select id="cfgNetwork">
        <option value="devnet" ${(cfg.network || 'devnet') === 'devnet' ? 'selected' : ''}>${t('m.net.dev')}</option>
        <option value="mainnet" ${cfg.network === 'mainnet' ? 'selected' : ''}>${t('m.net.main')}</option>
      </select>
      <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" id="saveCfg">${t('m.save')}</button>
        <button class="btn secondary" id="cfgAirdrop" style="display:${(cfg.network || 'devnet') === 'devnet' ? '' : 'none'}">${t('m.faucet')}</button>
      </div>
      <div id="cfgMsg"></div>
    </div>
    <div class="card">
      <h2>${t('m.items')}</h2>
      <label>${t('m.pname')}</label>
      <input id="itName" placeholder="Kopi Susu Gula Aren">
      <label>${t('m.pprice')}</label>
      <input id="itPrice" type="number" min="1" placeholder="25000">
      <label>${t('m.pmemo')}</label>
      <input id="itMemo" placeholder="SKU-001">
      <div style="margin-top:14px"><button class="btn" id="addItem">${t('m.add')}</button></div>
      <div id="itemMsg"></div>
    </div>
  </div>
  <div class="card">
    <h2>${t('m.items').split(' (')[0]} (${items.length})</h2>
    ${items.length === 0 ? `<div class="empty">${t('m.empty')}</div>` :
      items.map((it, i) => `
      <div class="itemrow">
        <div>
          <div class="name">${esc(it.name)}</div>
          <div class="price">${fmtPrice(it.priceIDR)}${it.memo ? ' · ' + esc(it.memo) : ''}</div>
        </div>
        <div style="display:flex;gap:8px">
          <a class="btn small secondary" href="#/checkout?item=${i}">${t('m.checkout')}</a>
          <button class="btn small danger" data-del="${i}">${t('m.delete')}</button>
        </div>
      </div>`).join('')}
  </div>`;

  $('#cfgNetwork').onchange = () => { $('#cfgAirdrop').style.display = $('#cfgNetwork').value === 'devnet' ? '' : 'none'; };
  $('#saveCfg').onclick = () => {
    const wallet = $('#cfgWallet').value.trim();
    const network = $('#cfgNetwork').value;
    if (wallet && wallet.length < 32) { $('#cfgMsg').innerHTML = `<div class="alert err">${t('m.err.wallet')}</div>`; return; }
    store.cfg = { ...store.cfg, name: $('#cfgName').value.trim(), wallet, network, privyAppId: $('#cfgPrivy').value.trim(), rpc: $('#cfgRpc').value.trim() || NETS[network].rpc };
    $('#cfgMsg').innerHTML = `<div class="alert ok">${t('m.saved', { net: network.toUpperCase() })}</div>`;
  };
  $('#cfgAirdrop').onclick = () => {
    const wallet = $('#cfgWallet').value.trim();
    if (!wallet || wallet.length < 32) { $('#cfgMsg').innerHTML = `<div class="alert err">${t('m.err.faucet')}</div>`; return; }
    window.open('https://faucet.solana.com/?address=' + wallet, '_blank', 'noopener');
    $('#cfgMsg').innerHTML = `<div class="alert ok">${t('m.faucet.ok')}</div>`;
  };
  $('#addItem').onclick = () => {
    const name = $('#itName').value.trim();
    const price = parseInt($('#itPrice').value, 10);
    if (!name) { $('#itemMsg').innerHTML = `<div class="alert err">${t('m.err.name')}</div>`; return; }
    if (!price || price <= 0) { $('#itemMsg').innerHTML = `<div class="alert err">${t('m.err.price')}</div>`; return; }
    const items = store.items;
    items.push({ id: Date.now().toString(36), name, priceIDR: price, memo: $('#itMemo').value.trim() });
    store.items = items;
    renderMerchant();
  };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const items = store.items; items.splice(+b.dataset.del, 1); store.items = items; renderMerchant();
  });
}

/* ================= CHECKOUT ================= */
let pollTimer = null;
let payCtx = null;          // konteks pembayaran aktif (hasil generate QR)
const walletState = { provider: null, pubkey: null, connected: false };

function renderCheckout() {
  const cfg = store.cfg;
  const items = store.items;
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const preItem = parseInt(params.get('item') || '', 10);
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }

  $('#app').innerHTML = `
  <h1>${t('ck.h1')}</h1>
  <p class="sub">${t('ck.sub')}</p>
  <p class="refreshinfo" style="margin-top:-18px;margin-bottom:16px">${curBadge()}</p>
  ${(cfg.network || 'devnet') === 'devnet' ? `<div class="alert ok">${t('ck.devnet')}</div>` : ''}
  ${!cfg.wallet ? `<div class="alert info">${t('ck.nowallet')}</div>` : ''}
  <div class="grid2">
    <div class="card">
      <h2>${t('c1.title')}</h2>
      ${items.length === 0 ? `<div class="empty">${t('m.empty')}</div>` :
      `<label>${t('c1.prod')}</label><select id="selItem">
        ${items.map((it, i) => `<option value="${i}" ${i === preItem ? 'selected' : ''}>${esc(it.name)} — ${fmtPrice(it.priceIDR)}</option>`).join('')}
      </select>
      <div id="priceBox" style="margin-top:14px;font-size:.95rem;color:var(--muted)">${t('c1.price')} <b id="priceIDR" style="color:var(--fg)"></b></div>`}
    </div>
    <div class="card">
      <h2>${t('c2.title')}</h2>
      <label>${t('c2.token')}</label>
      <select id="selToken">
        ${(Object.entries(KNOWN_TOKENS).filter(([k]) => (cfg.network || 'devnet') === 'devnet' ? ['SOL'].includes(k) : true)).map(([k, tt]) => `<option value="${k}">${esc(tt.label)}</option>`).join('')}
        <option value="CUSTOM">${t('c2.custom')}</option>
      </select>
      <div id="customWrap" style="display:none">
        <label>${t('c2.mint')}</label>
        <input id="inMint" class="mono" placeholder="${t('c2.mint.ph')}">
      </div>
      ${(cfg.network || 'devnet') === 'devnet' ? `<p class="refreshinfo">${t('c2.devnote')}</p>` : ''}
      <button class="btn" id="genBtn" style="margin-top:16px">${t('c2.gen')}</button>
      <div id="rateMsg"></div>
    </div>
  </div>
  <div class="card" id="payCard" style="display:none">
    <h2>${t('c3.title')}</h2>
    <div class="grid2">
      <div style="text-align:center">
        <div class="qrbox" id="qrBox"></div>
        <div style="margin-top:12px"><a class="btn small secondary" id="openWallet" target="_blank" rel="noopener">${t('c3.open')}</a></div>
        <p class="refreshinfo" style="margin-top:10px">${t('c3.note')}</p>
      </div>
      <div>
        <div class="kv" id="payInfo"></div>
        <div class="statusline"><span class="dot wait" id="pollDot"></span><span id="pollText">${t('c3.wait')}</span></div>
      </div>
    </div>
  </div>
  <div class="card" id="walletCard">
    <h2>${t('c4.title')}</h2>
    <p class="sub" style="margin-bottom:12px">${t('c4.sub')}</p>
    <div id="walletBody"></div>
  </div>
  <div class="card" id="errCard" style="display:none"><div class="alert err" id="errText"></div></div>`;

  if (items.length === 0) { renderWallet(); return; }
  const updPrice = () => { $('#priceIDR').textContent = fmtPrice(items[+$('#selItem').value].priceIDR) + ' ' + t('cur.base', { idr: fmtIDR(items[+$('#selItem').value].priceIDR) }); };
  $('#selItem').onchange = updPrice; updPrice();

  $('#selToken').onchange = () => { $('#customWrap').style.display = $('#selToken').value === 'CUSTOM' ? '' : 'none'; };

  $('#genBtn').onclick = () => generatePayment(cfg, items);
  renderWallet();
}

async function cgFetch(path, params) {
  const u = new URL(CG_API + path);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u.toString(), { headers: { 'x-cg-pro-api-key': CG_KEY, 'accept': 'application/json' } });
  if (!r.ok) throw new Error(`CoinGecko API ${r.status}`);
  return r.json();
}

async function generatePayment(cfg, items) {
  $('#rateMsg').innerHTML = '';
  try {
    const item = items[+$('#selItem').value];
    const tokenKey = $('#selToken').value;
    const wallet = cfg.wallet || '4LrwqLXR3YR5G5QWQJfdWHRYdxZ9MqwABXPX1nSP7pFN';
    const network = cfg.network || 'devnet';
    const rpc = cfg.rpc || NETS[network].rpc;

    let coin, mint, decimals, tokenPriceIDR;
    if (tokenKey === 'CUSTOM') {
      mint = $('#inMint').value.trim();
      if (mint.length < 32) throw new Error('Mint address token SPL tidak valid.');
      const d = await cgFetch('/onchain/networks/solana/tokens/' + encodeURIComponent(mint) + '/info', {});
      decimals = d?.decimals ?? 6;
      const p = await cgFetch('/onchain/simple/networks/solana/price', { addresses: mint });
      const usdPrice = p?.[mint]?.usd;
      if (!usdPrice) throw new Error('Harga token tidak ditemukan di CoinGecko on-chain data.');
      const fx = await getUsdIdr();
      tokenPriceIDR = usdPrice * fx;
      coin = null;
    } else {
      const t = KNOWN_TOKENS[tokenKey];
      coin = t.coin; mint = tokenKey === 'USDC' ? NETS[network].usdc : t.mint;
      decimals = tokenKey === 'USDC' || tokenKey === 'USDT' ? 6 : (tokenKey === 'BONK' ? 5 : 9);
      const data = await cgFetch('/simple/price', { ids: coin, vs_currencies: 'idr,usd' });
      tokenPriceIDR = data?.[coin]?.idr;
      if (!tokenPriceIDR) throw new Error('Harga IDR tidak tersedia dari CoinGecko.');
    }

    const amount = item.priceIDR / tokenPriceIDR;
    const rounded = amount.toFixed(decimals);
    const reference = randomReference();
    const startedAt = Math.floor(Date.now() / 1000);

    const q = new URLSearchParams({
      amount: rounded, reference,
      label: cfg.name || 'KOINPAY Merchant',
      message: `Pembayaran ${item.name}`,
    });
    if (item.memo) q.set('memo', item.memo);
    if (mint) q.set('spl-token', mint);
    if (network === 'devnet') q.set('cluster', 'devnet'); // wallet mobile otomatis pilih Devnet
    const payUrl = `solana:${wallet}?${q.toString()}`;

    $('#qrBox').innerHTML = '';
    new QRCode($('#qrBox'), { text: payUrl, width: 224, height: 224, correctLevel: QRCode.CorrectLevel.M });
    const open = $('#openWallet'); open.href = payUrl; open.style.display = '';

    $('#payCard').style.display = '';
    $('#payInfo').innerHTML = `
      <dt>${t('pi.prod')}</dt><dd>${esc(item.name)}</dd>
      <dt>${t('pi.mprice')}</dt><dd><b>${fmtPrice(item.priceIDR)}</b> <span style="color:var(--muted)">${t('cur.base', { idr: fmtIDR(item.priceIDR) })}</span></dd>
      <dt>${t('pi.tprice', { tok: esc(tokenKey === 'CUSTOM' ? t('pi.token') : tokenKey) })}</dt><dd class="mono">≈ ${fmtPrice(tokenPriceIDR)} / ${t('pi.token')} <span class="tag info">${t('pi.cg')}</span></dd>
      <dt>${t('pi.amount')}</dt><dd><b>${fmtNum(rounded, decimals)} ${esc(tokenKey === 'CUSTOM' ? t('pi.token') : tokenKey)}</b></dd>
      <dt>${t('pi.recipient')}</dt><dd class="mono">${esc(wallet)}</dd>
      <dt>Settlement</dt><dd>${t(network === 'devnet' ? 'pi.settle.dev' : 'pi.settle.main')}</dd>
      <dt>${t('pi.network')}</dt><dd><span class="tag ${network === 'devnet' ? 'warn' : 'ok'}">${network.toUpperCase()}</span> ${t(network === 'devnet' ? 'net.dev' : 'net.main')}</dd>
      <dt>${t('pi.reference')}</dt><dd class="mono">${esc(reference)}</dd>`;

    // start polling
    if (pollTimer) clearInterval(pollTimer);
    $('#pollText').textContent = t('c3.wait');
    $('#pollDot').className = 'dot wait';
    pollTimer = setInterval(() => verifyPayment(rpc, wallet, reference, startedAt, item, tokenKey, rounded, tokenPriceIDR), 8000);
    payCtx = { rpc, wallet, reference, startedAt, item, tokenKey, rounded, decimals, mint, priceIDR: item.priceIDR, tokenPriceIDR, network };
    renderWallet();
  } catch (e) {
    $('#payCard').style.display = 'none';
    $('#errCard').style.display = '';
    $('#errText').textContent = t('ck.err', { e: e.message });
  }
}

async function getUsdIdr() {
  const data = await cgFetch('/simple/price', { ids: 'solana', vs_currencies: 'usd,idr' });
  const fx = data?.solana?.usd ? data.solana.idr / data.solana.usd : null;
  if (!fx) throw new Error('Tidak bisa menghitung kurs USD→IDR dari CoinGecko.');
  return fx;
}

async function rpcCall(rpc, method, params) {
  const r = await fetch(rpc, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!r.ok) throw new Error('RPC ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'RPC error');
  return j.result;
}

async function verifyPayment(rpc, wallet, reference, startedAt, item, tokenKey, amountStr, tokenPriceIDR) {
  try {
    const sigs = await rpcCall(rpc, 'getSignaturesForAddress', [wallet, { limit: 8 }]);
    if (!sigs || !sigs.length) return;
    for (const s of sigs) {
      if (s.blockTime < startedAt - 5) continue;
      const tx = await rpcCall(rpc, 'getTransaction', [s.signature, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]);
      if (!tx) continue;
      const keys = (tx.transaction.message.accountKeys || []).map(k => (typeof k === 'string' ? k : k?.toString?.()));
      const okRef = keys.includes(reference);
      if (!okRef) continue; // hanya transaksi yang membawa reference dari QR Solana Pay
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      $('#pollDot').className = 'dot ok';
      $('#pollText').textContent = t('v.ok');
      saveProof({ reference, signature: s.signature, blockTime: tx.blockTime, item: item.name, itemIDR: item.priceIDR, token: tokenKey, tokenAmount: amountStr, tokenPriceIDR, wallet, explorer: `https://solscan.io/tx/${s.signature}` });
      location.hash = '#/proofs';
      return;
    }
  } catch (e) {
    $('#pollText').textContent = t('v.rpcerr', { e: e.message });
  }
}

/* ================= AUTH PELANGGAN (Solana wallet + Privy email) ================= */
let privyCtx = null; // { privy, mod, frame }
let authState = { solana: null, privy: JSON.parse(localStorage.getItem('koinpay_privy_session') || 'null') };

async function loadPrivy(appId) {
  if (privyCtx) return privyCtx;
  const mod = await import('https://esm.sh/@privy-io/js-sdk-core');
  const Privy = mod.default || mod.Privy;
  const privy = new Privy({ appId, storage: new mod.LocalStorage() }); // SDK browser butuh storage eksplisit
  const frame = document.createElement('iframe');
  frame.src = await privy.embeddedWallet.getURL();
  frame.allow = 'publickey-credentials-get *; clipboard-write';
  frame.style.cssText = 'display:none';
  document.body.appendChild(frame);
  frame.addEventListener('load', () => { try { privy.setMessagePoster(frame.contentWindow); } catch {} });
  window.addEventListener('message', e => { try { privy.embeddedWallet.onMessage(e.data); } catch {} });
  await new Promise(r => setTimeout(r, 1200));
  privyCtx = { privy, mod, frame };
  return privyCtx;
}

function renderAuth(msg, cls) {
  const body = $('#authBody');
  if (!body) return;
  const cfg = store.cfg;
  const solProv = getWalletProvider();

  const connected = authState.solana || authState.privy;
  if (connected) {
    body.innerHTML = `
      <span class="tag ok">${t('auth.connected')}</span>
      ${authState.solana ? `<div style="margin-top:8px">${t('auth.ext')} <b class="mono">${esc(authState.solana)}</b></div>` : ''}
      ${authState.privy ? `<div style="margin-top:8px">${t('auth.privy')} <b>${esc(authState.privy.email)}</b><br>${t('auth.privy.w')} <b class="mono">${esc(authState.privy.address)}</b></div>` : ''}
      <div style="margin-top:12px"><button class="btn small secondary" id="authOut">${t('auth.out')}</button></div>
      ${msg ? `<div class="alert ${cls || 'err'}" style="margin-top:10px">${esc(msg)}</div>` : ''}`;
    $('#authOut').onclick = () => {
      authState.solana = null;
      if (authState.privy) { try { privyCtx?.privy.auth.logout?.(); } catch {} }
      authState.privy = null; localStorage.removeItem('koinpay_privy_session');
      renderAuth();
    };
    return;
  }

  body.innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
      <button class="btn" id="authSolBtn">${solProv ? t('auth.connect') : t('auth.connect2')}</button>
      <button class="btn secondary" id="authPrivyBtn">${t('auth.gmail')}</button>
    </div>
    <div id="authExtra" style="margin-top:10px"></div>
    ${msg ? `<div class="alert ${cls || 'err'}" style="margin-top:10px">${esc(msg)}</div>` : ''}
    <p class="refreshinfo" style="margin-top:10px">${t('auth.desc')}</p>`;

  $('#authSolBtn').onclick = async () => {
    try {
      const prov = getWalletProvider();
      if (!prov) { renderAuth(t('auth.nowallet')); return; }
      const res = await prov.connect();
      const pk = res.publicKey?.toString?.() || prov.publicKey.toString();
      authState.solana = pk;
      renderAuth(null, 'ok');
    } catch (e) { renderAuth(t('auth.cancel', { e: e.message || e })); }
  };
  $('#authPrivyBtn').onclick = () => renderPrivyEmail();
}

function renderPrivyEmail() {
  const cfg = store.cfg;
  const appId = cfg.privyAppId || PRIVY_APP_ID;
  if (!appId) {
    renderAuth(t('auth.noappid'));
    return;
  }
  $('#authExtra').innerHTML = `
    <label>${t('auth.email')}</label>
    <input id="privyEmail" type="email" placeholder="${t('auth.email.ph')}">
    <button class="btn small" id="privySend" style="margin-top:10px">${t('auth.send')}</button>
    <div id="privyStep2"></div>`;
  $('#privySend').onclick = async () => {
    const email = $('#privyEmail').value.trim();
    if (!email.includes('@')) { $('#privyStep2').innerHTML = '<div class="alert err">Email tidak valid.</div>'; return; }
    try {
      $('#privyStep2').innerHTML = `<div class="alert info">${t('auth.send')}…</div>`;
      const { privy } = await loadPrivy(appId);
      await privy.auth.email.sendCode(email);
      $('#privyStep2').innerHTML = `
        <div class="alert info">${t('auth.otp.sent', { email: esc(email) })}</div>
        <label>${t('auth.otp')}</label>
        <input id="privyCode" inputmode="numeric" placeholder="123456">
        <button class="btn small" id="privyVerify" style="margin-top:10px">${t('auth.verify')}</button>`;
      $('#privyVerify').onclick = verifyPrivy;
    } catch (e) {
      $('#privyStep2').innerHTML = `<div class="alert err">${t('auth.otperr', { e: esc(e.message || e) })}</div>`;
    }
  };
}

async function verifyPrivy() {
  const cfg = store.cfg;
  const email = $('#privyEmail').value.trim();
  const code = $('#privyCode').value.trim();
  try {
    $('#privyStep2').innerHTML = '<div class="alert info">…</div>';
    const { privy, mod } = await loadPrivy(cfg.privyAppId || PRIVY_APP_ID);
    const session = await privy.auth.email.loginWithCode(email, code, undefined, { solana: { createOnLogin: 'users-without-wallets' } });
    let user = session.user;
    let wallet = mod.getUserEmbeddedSolanaWallet?.(user);
    if (!wallet) {
      $('#privyStep2').innerHTML = `<div class="alert info">${t('auth.creating')}</div>`;
      const res = await privy.embeddedWallet.createSolana();
      if (res?.user) user = res.user;
      wallet = mod.getUserEmbeddedSolanaWallet?.(user) || (res?.wallet ?? null);
    }
    const address = wallet?.address || wallet?.address?.toString?.() || '';
    if (!address) throw new Error(t('auth.wready'));
    authState.privy = { email, address };
    localStorage.setItem('koinpay_privy_session', JSON.stringify(authState.privy));
    renderAuth(null, 'ok');
  } catch (e) {
    $('#privyStep2').innerHTML = `<div class="alert err">${t('auth.loginerr', { e: esc(e.message || e) })}</div>`;
  }
}


const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

function getWalletProvider() {
  return window.phantom?.solana || (window.solana?.isPhantom ? window.solana : null) || window.solflare || null;
}

function walletLibsReady() { return typeof solanaWeb3 !== 'undefined'; }

/* Instruksi SPL Token ditulis manual di atas web3.js (bundle iife spl-token tidak tersedia) */
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXdYuMeLN5DYhH6LPuC';
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';

function deriveAta(mint, owner) {
  const [ata] = solanaWeb3.PublicKey.findProgramAddressSync(
    [owner.toBuffer(), new solanaWeb3.PublicKey(TOKEN_PROGRAM).toBuffer(), mint.toBuffer()],
    new solanaWeb3.PublicKey(ATA_PROGRAM));
  return ata;
}
function createAtaInstruction(payer, owner, mint, ata) {
  return new solanaWeb3.TransactionInstruction({
    programId: new solanaWeb3.PublicKey(ATA_PROGRAM),
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: ata, isSigner: false, isWritable: true },
      { pubkey: new solanaWeb3.PublicKey(SYSTEM_PROGRAM), isSigner: false, isWritable: false },
      { pubkey: new solanaWeb3.PublicKey(TOKEN_PROGRAM), isSigner: false, isWritable: false },
    ],
    data: new Uint8Array(0),
  });
}
function splTransferInstruction(source, dest, owner, amountBig) {
  const data = new Uint8Array(9);
  data[0] = 3; // instruction index 3 = Transfer
  new DataView(data.buffer).setBigUint64(1, amountBig, true);
  return new solanaWeb3.TransactionInstruction({
    programId: new solanaWeb3.PublicKey(TOKEN_PROGRAM),
    keys: [
      { pubkey: source, isSigner: false, isWritable: true },
      { pubkey: dest, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
    ],
    data,
  });
}

function renderWallet(msg, cls) {
  const body = $('#walletBody');
  if (!body) return;
  const prov = getWalletProvider();

  if (!walletLibsReady()) {
    body.innerHTML = '<div class="alert info">@solana/web3.js CDN</div>';
    return;
  }
  if (!prov) {
    body.innerHTML = `<div class="alert info">${t('auth.nowalletshort')} ${t('auth.nowallet.a')}</div>`;
    return;
  }

  if (!walletState.connected) {
    body.innerHTML = `<button class="btn" id="connectBtn">${t('auth.connect')}</button><div id="walletMsg">${msg ? `<div class="alert ${cls || 'err'}">${esc(msg)}</div>` : ''}</div>`;
    $('#connectBtn').onclick = connectWallet;
    return;
  }

  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <div>
        <span class="tag ok">${t('auth.connected')}</span> <b class="mono" id="walletAddr">${esc(walletState.pubkey.toString())}</b>
      </div>
      <button class="btn small secondary" id="discBtn">${t('auth.out')}</button>
    </div>
    <div id="walletBalances" style="margin-top:12px;font-size:.9rem"><span class="skeleton"></span></div>
    <div id="walletMsg">${msg ? `<div class="alert ${cls || 'err'}">${esc(msg)}</div>` : ''}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn" id="payNowBtn" ${payCtx ? '' : 'disabled'}>${t('w.pay')}</button>
      ${(payCtx?.network || netOf(store.cfg).network || 'devnet') === 'devnet' ? `<button class="btn secondary" id="airdropBtn">${t('w.faucet')}</button>` : ''}
    </div>
    ${(payCtx?.network || netOf(store.cfg).network || 'devnet') === 'devnet' ? `<p class="refreshinfo">${t('w.faucet.note')}</p>` : ''}
    ${payCtx ? '' : `<p class="refreshinfo">${t('w.payneed')}</p>`}`;

  $('#discBtn').onclick = () => { try { prov.disconnect?.(); } catch {} walletState.connected = false; walletState.pubkey = null; renderWallet(); };
  $('#payNowBtn')?.addEventListener('click', () => payWithWallet());
  $('#airdropBtn')?.addEventListener('click', () => {
    window.open('https://faucet.solana.com/?address=' + walletState.pubkey.toString(), '_blank', 'noopener');
    renderWallet(t('w.faucet.msg'), 'ok');
  });
  refreshBalances();
}

async function connectWallet() {
  try {
    const prov = getWalletProvider();
    const res = await prov.connect();
    const pk = new solanaWeb3.PublicKey(res.publicKey?.toString?.() || prov.publicKey.toString());
    walletState.provider = prov; walletState.pubkey = pk; walletState.connected = true;
    renderWallet(null, 'ok');
  } catch (e) {
    renderWallet(t('auth.cancel', { e: e.message }));
  }
}

async function refreshBalances() {
  const el = $('#walletBalances');
  if (!el || !walletState.connected) return;
  try {
    const rpc = (store.cfg.rpc || netOf(store.cfg).rpc);
    const pk = walletState.pubkey;
    const lamports = await rpcCall(rpc, 'getBalance', [pk.toString()]);
    const sol = lamports / 1e9;
    let usdcHtml = '';
    if ((store.cfg.network || 'devnet') !== 'devnet') {
      try {
        const r = await rpcCall(rpc, 'getTokenAccountsByOwner', [pk.toString(), { mint: netOf(store.cfg).usdc }, { encoding: 'jsonParsed' }]);
        let usdc = 0;
        for (const acc of (r.value || [])) usdc += parseFloat(acc.account.data.parsed.info.tokenAmount.uiAmount || 0);
        usdcHtml = ` · <b>${fmtNum(usdc, 2)} USDC</b>`;
      } catch { /* token balance opsional */ }
    }
    el.innerHTML = `${t('w.bal')} <b>${fmtNum(sol, 5)} SOL</b>${usdcHtml}`;
  } catch (e) {
    el.innerHTML = `<span style="color:var(--warn)">${t('w.balanceerr', { e: esc(e.message) })}</span>`;
  }
}

async function payWithWallet() {
  const prov = walletState.provider;
  if (!prov || !payCtx || !walletLibsReady()) return;

  if (payCtx.tokenKey === 'CUSTOM') {
    renderWallet(t('w.custom'));
    return;
  }

  try {
    $('#walletMsg').innerHTML = `<div class="alert info">${t('w.building')}</div>`;
    const payer = walletState.pubkey;
    const merchant = new solanaWeb3.PublicKey(payCtx.wallet);
    const refPk = new solanaWeb3.PublicKey(payCtx.reference);
    const tx = new solanaWeb3.Transaction();

    if (payCtx.tokenKey === 'SOL') {
      const lamports = BigInt(Math.round(parseFloat(payCtx.rounded) * 1e9));
      // SystemProgram transfer dengan reference sebagai key tambahan (standar Solana Pay)
      const data = new Uint8Array(12);
      new DataView(data.buffer).setUint32(0, 2, true); // instruction index 2 = Transfer
      new DataView(data.buffer).setBigUint64(4, lamports, true);
      tx.add(new solanaWeb3.TransactionInstruction({
        programId: new solanaWeb3.PublicKey('11111111111111111111111111111111'),
        keys: [
          { pubkey: payer, isSigner: true, isWritable: true },
          { pubkey: merchant, isSigner: false, isWritable: true },
          { pubkey: refPk, isSigner: false, isWritable: false },
        ],
        data,
      }));
    } else {
      // SPL (USDC/USDT/JUP/BONK): transfer antar-ATA + instruction memo berisi reference
      const mint = new solanaWeb3.PublicKey(payCtx.mint);
      const source = deriveAta(mint, payer);
      const dest = deriveAta(mint, merchant);
      const destAcc = await rpcCall(payCtx.rpc, 'getTokenAccountBalance', [dest.toString()]).catch(() => null);
      if (!destAcc) tx.add(createAtaInstruction(payer, merchant, mint, dest));
      const units = BigInt(Math.round(parseFloat(payCtx.rounded) * Math.pow(10, payCtx.decimals)));
      tx.add(splTransferInstruction(source, dest, payer, units));
      tx.add(new solanaWeb3.TransactionInstruction({
        programId: new solanaWeb3.PublicKey(MEMO_PROGRAM),
        keys: [{ pubkey: refPk, isSigner: false, isWritable: false }],
        data: new Uint8Array(0),
      }));
    }

    // cek saldo cukup sebelum mengirim
    if (payCtx.tokenKey === 'SOL') {
      const need = BigInt(Math.round(parseFloat(payCtx.rounded) * 1e9)) + 10000n; // + buffer fee
      const bal = BigInt(await rpcCall(payCtx.rpc, 'getBalance', [payer.toString()]));
      if (bal < need) throw new Error(t('w.need', { need: fmtNum(Number(need) / 1e9, 5), bal: fmtNum(Number(bal) / 1e9, 5) }));
    }

    const { blockhash, lastValidBlockHeight } = await rpcCall(payCtx.rpc, 'getLatestBlockhash', []);
    tx.recentBlockhash = blockhash; tx.feePayer = payer;

    $('#walletMsg').innerHTML = `<div class="alert info">${t('w.await')}</div>`;
    let sig;
    if (prov.signAndSendTransaction) {
      const res = await prov.signAndSendTransaction(tx);
      sig = res.signature;
    } else {
      const signed = await prov.signTransaction(tx);
      const raw = signed.serialize();
      sig = await rpcCall(payCtx.rpc, 'sendTransaction', [raw.toString('base64'), { encoding: 'base64' }]);
    }

    $('#walletMsg').innerHTML = `<div class="alert info">${t('w.sending')}</div>`;
    const ok = await confirmSignature(payCtx.rpc, sig, lastValidBlockHeight);
    if (!ok) throw new Error(t('w.conferr'));

    $('#walletMsg').innerHTML = `<div class="alert ok">${t('w.confirmed')}</div>`;
    saveProof({ reference: payCtx.reference, signature: sig, blockTime: Math.floor(Date.now() / 1000), item: payCtx.item.name, itemIDR: payCtx.priceIDR, token: payCtx.tokenKey, tokenAmount: payCtx.rounded, tokenPriceIDR: payCtx.tokenPriceIDR, wallet: payCtx.wallet, explorer: `https://solscan.io/tx/${sig}`, via: 'in-app wallet' });
    location.hash = '#/proofs';
  } catch (e) {
    renderWallet(t('w.fail', { e: e.message || e }));
  }
}

async function confirmSignature(rpc, sig, lastValidBlockHeight) {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await rpcCall(rpc, 'getSignatureStatuses', [[sig], { searchTransactionHistory: false }]);
      const st = r.value?.[0];
      if (st && st.confirmationStatus && st.err === null) return true;
      if (st && st.err) return false;
    } catch { /* retry */ }
    await new Promise(res => setTimeout(res, 2000));
  }
  return false;
}


function renderProofs() {
  const proofs = store.proofs.slice().reverse();
  $('#app').innerHTML = `
  <h1>${t('p.h1')}</h1>
  <p class="sub">${t('p.sub')}</p>
  ${proofs.length === 0 ? `<div class="card"><div class="empty">${t('p.empty')}</div></div>` :
    proofs.map((p, i) => `
    <div class="proof">
      <span class="stamp tag ok">${t('p.paid', { date: new Date(p.blockTime * 1000).toLocaleString('id-ID') })}</span>
      <div class="bigcheck"><svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M4 12.5l5 5L20 7" stroke="#14F195" stroke-width="2.6" stroke-linecap="round"/></svg></div>
      <h2>${t('p.received', { item: esc(p.item) })}</h2>
      <dl class="kv">
        <dt>${t('p.no')}</dt><dd class="mono">KP-${esc(p.reference.slice(0, 8).toUpperCase())}</dd>
        <dt>${t('p.bill')}</dt><dd>${fmtPrice(p.itemIDR)} <span style="color:var(--muted)">${t('cur.base', { idr: fmtIDR(p.itemIDR) })}</span></dd>
        <dt>${t('p.paidwith')}</dt><dd>${fmtNum(p.tokenAmount, 9)} ${esc(p.token)} ${t('p.at', { p: fmtPrice(p.tokenPriceIDR) })}</dd>
        <dt>${t('p.recipient')}</dt><dd class="mono">${esc(p.wallet)}</dd>
        <dt>${t('p.sig')}</dt><dd class="mono">${esc(p.signature)}</dd>
        <dt>${t('p.ref')}</dt><dd class="mono">${esc(p.reference)}</dd>
      </dl>
      <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
        <a class="btn small secondary" href="${esc(p.explorer)}" target="_blank" rel="noopener">${t('p.solscan')}</a>
        <button class="btn small secondary" data-dl="${i}">${t('p.download')}</button>
      </div>
    </div>`).join('')}
  ${proofs.length ? '' : ''}
  <p class="refreshinfo" style="margin-top:10px">${t('p.note')}</p>`;

  document.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => {
    const p = proofs[+b.dataset.dl];
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `koinpay-bukti-${p.reference.slice(0, 8)}.json`;
    a.click();
  });
}

function saveProof(p) {
  const proofs = store.proofs;
  if (!proofs.some(x => x.signature === p.signature)) proofs.push(p);
  store.proofs = proofs;
}

navigate();
ensureFx();
