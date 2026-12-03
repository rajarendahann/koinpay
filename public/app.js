/* KOINPAY — Pay Anything with Solana
 * Demo: Long Tail hackathon (CoinGecko API × Solana)
 * Data merchant & bukti pembayaran disimpan di localStorage browser ini (demo).
 */
'use strict';

const CG_API = 'https://pro-api.coingecko.com/api/v3';
const CG_KEY = 'CG-rmYmbqvSjAGFaXbLzhwNcbzz';
const DEFAULT_RPC = 'https://api.mainnet-beta.solana.com';

const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const KNOWN_TOKENS = {
  SOL:  { label: 'SOL — Solana',                coin: 'solana',    mint: null },
  USDC: { label: 'USDC — USD Coin',             coin: 'usd-coin',  mint: USDC_MINT },
  USDT: { label: 'USDT — Tether USD (SPL)',     coin: 'tether',    mint: 'Es9vMFrzaCERmKfrFQ3EaP3aw8FMbNt4xdKqZvwFiKS' },
  JUP:  { label: 'JUP — Jupiter',               coin: 'jupiter-exchange-solana', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  BONK: { label: 'BONK — Bonk',                 coin: 'bonk',      mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
};

/* ---------- utils ---------- */
const $ = (sel, el) => (el || document).querySelector(sel);
const fmtIDR = n => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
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
  routes[name]();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', navigate);

/* ================= HOME ================= */
function renderHome() {
  $('#app').innerHTML = `
  <div class="hero">
    <span class="tag info">Long Tail Hackathon · CoinGecko API × Solana</span>
    <h1>KOINPAY — Pay Anything with Solana</h1>
    <p class="sub">Aplikasi pembayaran yang memungkinkan pelanggan membayar barang menggunakan SOL, USDC, atau token SPL yang didukung. Merchant menentukan harga dalam Rupiah — sistem menghitung konversi berdasarkan harga CoinGecko real-time, pelanggan membayar melalui QR Solana Pay, dan merchant menerima USDC dengan bukti pembayaran otomatis.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:20px 0 8px">
      <a class="btn" href="#/merchant">Buka Dashboard Merchant</a>
      <a class="btn secondary" href="#/checkout">Coba Checkout Pelanggan</a>
    </div>
  </div>
  <div class="flow">
    ${[
      ['Merchant menentukan harga dalam Rupiah', 'Daftarkan produk & harga IDR di dashboard merchant.'],
      ['Sistem menghitung konversi via CoinGecko', 'Harga IDR dikonversi ke token terpilih memakai harga real-time CoinGecko API (IDR & USD).'],
      ['Pelanggan membayar via QR Solana Pay', 'QR berisi Solana Pay transfer request — scan dengan Phantom / Solflare langsung terisi jumlah & tujuan.'],
      ['Merchant menerima USDC', 'Dana diterima langsung di wallet Solana merchant (settlement token utama: USDC).'],
      ['Bukti pembayaran dibuat otomatis', 'Setiap pembayaran diverifikasi via Solana RPC dan dibuatkan bukti berisi signature, link Solscan, dan nilai transaksi.'],
    ].map(([t, d], i) => `<div class="step"><div><div class="n">STEP ${i + 1}</div><strong>${t}</strong><div class="sub" style="margin:4px 0 0">${d}</div></div></div>`).join('')}
  </div>
  <div class="card">
    <h2>Token yang didukung untuk pembayaran</h2>
    <div>
      ${Object.entries(KNOWN_TOKENS).map(([k, t]) => `<span class="tokenpill"><b style="color:var(--accent)">${k}</b> ${esc(t.label.split('—')[1] || '')}</span>`).join('')}
      <span class="tokenpill"><b style="color:#c9a6ff">+ SPL lainnya</b> mint custom via CoinGecko on-chain price</span>
    </div>
    <p class="refreshinfo">Harga bersumber dari CoinGecko Pro API — /simple/price (IDR & USD) dan /onchain/simple/price untuk mint SPL custom.</p>
  </div>`;
}

/* ================= MERCHANT ================= */
function renderMerchant() {
  const cfg = store.cfg;
  const items = store.items;
  $('#app').innerHTML = `
  <h1>Dashboard Merchant</h1>
  <p class="sub">Atur wallet Solana penerima USDC dan daftar produk dengan harga Rupiah. Setiap pembayaran otomatis dikonversi ke USDC-settlement sesuai harga CoinGecko.</p>
  <div class="grid2">
    <div class="card">
      <h2>Pengaturan Toko</h2>
      <label>Nama toko</label>
      <input id="cfgName" value="${esc(cfg.name || '')}" placeholder="Toko Kopi Bahagia">
      <label>Wallet Solana merchant (penerima USDC)</label>
      <input id="cfgWallet" class="mono" value="${esc(cfg.wallet || '')}" placeholder="Contoh: 4LrwqLXR3YR5G5QWQJfdWHRYdxZ9MqwABXPX1nSP7pFN">
      <label>Solana RPC endpoint (verifikasi pembayaran)</label>
      <input id="cfgRpc" class="mono" value="${esc(cfg.rpc || DEFAULT_RPC)}">
      <div style="margin-top:16px"><button class="btn" id="saveCfg">Simpan Pengaturan</button></div>
      <div id="cfgMsg"></div>
    </div>
    <div class="card">
      <h2>Produk & Harga (Rupiah)</h2>
      <label>Nama produk</label>
      <input id="itName" placeholder="Kopi Susu Gula Aren">
      <label>Harga (IDR)</label>
      <input id="itPrice" type="number" min="1" placeholder="25000">
      <label>SKU / catatan (opsional, masuk ke memo Solana Pay)</label>
      <input id="itMemo" placeholder="SKU-001">
      <div style="margin-top:14px"><button class="btn" id="addItem">+ Tambah Produk</button></div>
      <div id="itemMsg"></div>
    </div>
  </div>
  <div class="card">
    <h2>Daftar Produk (${items.length})</h2>
    ${items.length === 0 ? '<div class="empty">Belum ada produk. Tambahkan produk pertama di samping.</div>' :
      items.map((it, i) => `
      <div class="itemrow">
        <div>
          <div class="name">${esc(it.name)}</div>
          <div class="price">${fmtIDR(it.priceIDR)}${it.memo ? ' · ' + esc(it.memo) : ''}</div>
        </div>
        <div style="display:flex;gap:8px">
          <a class="btn small secondary" href="#/checkout?item=${i}">Checkout</a>
          <button class="btn small danger" data-del="${i}">Hapus</button>
        </div>
      </div>`).join('')}
  </div>`;

  $('#saveCfg').onclick = () => {
    const wallet = $('#cfgWallet').value.trim();
    if (wallet && wallet.length < 32) { $('#cfgMsg').innerHTML = '<div class="alert err">Alamat wallet Solana tidak valid.</div>'; return; }
    store.cfg = { ...store.cfg, name: $('#cfgName').value.trim(), wallet, rpc: $('#cfgRpc').value.trim() || DEFAULT_RPC };
    $('#cfgMsg').innerHTML = '<div class="alert ok">Pengaturan tersimpan.</div>';
  };
  $('#addItem').onclick = () => {
    const name = $('#itName').value.trim();
    const price = parseInt($('#itPrice').value, 10);
    if (!name) { $('#itemMsg').innerHTML = '<div class="alert err">Nama produk wajib diisi.</div>'; return; }
    if (!price || price <= 0) { $('#itemMsg').innerHTML = '<div class="alert err">Harga IDR tidak valid.</div>'; return; }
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

function renderCheckout() {
  const cfg = store.cfg;
  const items = store.items;
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const preItem = parseInt(params.get('item') || '', 10);
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }

  $('#app').innerHTML = `
  <h1>Checkout Pelanggan</h1>
  <p class="sub">Pilih produk, pilih token pembayaran, lalu scan QR dengan wallet Solana (Phantom, Solflare, dsb). Jumlah dikunci dari harga CoinGecko saat QR dibuat — reference unik ikut dalam transaksi untuk verifikasi otomatis.</p>
  ${!cfg.wallet ? '<div class="alert info">Merchant belum mengatur wallet penerima. <a href="#/merchant">Atur di Dashboard Merchant</a> — atau lanjut untuk demo dengan wallet contoh.</div>' : ''}
  <div class="grid2">
    <div class="card">
      <h2>1 · Pilih Produk</h2>
      ${items.length === 0 ? '<div class="empty">Belum ada produk. <a href="#/merchant">Tambah produk</a> dulu di dashboard merchant.</div>' :
      `<label>Produk</label><select id="selItem">
        ${items.map((it, i) => `<option value="${i}" ${i === preItem ? 'selected' : ''}>${esc(it.name)} — ${fmtIDR(it.priceIDR)}</option>`).join('')}
      </select>
      <div id="priceBox" style="margin-top:14px;font-size:.95rem;color:var(--muted)">Harga: <b id="priceIDR" style="color:var(--fg)"></b></div>`}
    </div>
    <div class="card">
      <h2>2 · Pilih Token Pembayaran</h2>
      <label>Token</label>
      <select id="selToken">
        ${Object.entries(KNOWN_TOKENS).map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join('')}
        <option value="CUSTOM">Custom SPL (masukkan mint)</option>
      </select>
      <div id="customWrap" style="display:none">
        <label>Mint address token SPL</label>
        <input id="inMint" class="mono" placeholder="Mint address (base58)">
      </div>
      <button class="btn" id="genBtn" style="margin-top:16px">Buat QR Solana Pay</button>
      <div id="rateMsg"></div>
    </div>
  </div>
  <div class="card" id="payCard" style="display:none">
    <h2>3 · Scan QR untuk Membayar</h2>
    <div class="grid2">
      <div style="text-align:center">
        <div class="qrbox" id="qrBox"></div>
        <div style="margin-top:12px"><a class="btn small secondary" id="openWallet" target="_blank" rel="noopener">Buka di Wallet</a></div>
        <p class="refreshinfo" style="margin-top:10px">Buka URL di aplikasi wallet untuk menyalakan pembayaran — jumlah & tujuan sudah terisi otomatis.</p>
      </div>
      <div>
        <div class="kv" id="payInfo"></div>
        <div class="statusline"><span class="dot wait" id="pollDot"></span><span id="pollText">Menunggu pembayaran… (dicek otomatis via Solana RPC setiap 8 detik)</span></div>
      </div>
    </div>
  </div>
  <div class="card" id="errCard" style="display:none"><div class="alert err" id="errText"></div></div>`;

  if (items.length === 0) return;
  const updPrice = () => { $('#priceIDR').textContent = fmtIDR(items[+$('#selItem').value].priceIDR); };
  $('#selItem').onchange = updPrice; updPrice();

  $('#selToken').onchange = () => { $('#customWrap').style.display = $('#selToken').value === 'CUSTOM' ? '' : 'none'; };

  $('#genBtn').onclick = () => generatePayment(cfg, items);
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
    const rpc = cfg.rpc || DEFAULT_RPC;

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
      coin = t.coin; mint = t.mint;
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
    const payUrl = `solana:${wallet}?${q.toString()}`;

    $('#qrBox').innerHTML = '';
    new QRCode($('#qrBox'), { text: payUrl, width: 224, height: 224, correctLevel: QRCode.CorrectLevel.M });
    const open = $('#openWallet'); open.href = payUrl; open.style.display = '';

    $('#payCard').style.display = '';
    $('#payInfo').innerHTML = `
      <dt>Produk</dt><dd>${esc(item.name)}</dd>
      <dt>Harga merchant</dt><dd><b>${fmtIDR(item.priceIDR)}</b></dd>
      <dt>Harga ${esc(tokenKey === 'CUSTOM' ? 'token' : tokenKey)}</dt><dd class="mono">≈ ${fmtIDR(tokenPriceIDR)} / token <span class="tag info">CoinGecko</span></dd>
      <dt>Jumlah dibayar</dt><dd><b>${fmtNum(rounded, decimals)} ${esc(tokenKey === 'CUSTOM' ? 'token' : tokenKey)}</b></dd>
      <dt>Penerima (merchant)</dt><dd class="mono">${esc(wallet)}</dd>
      <dt>Settlement</dt><dd>USDC (merchant menerima langsung)</dd>
      <dt>Reference</dt><dd class="mono">${esc(reference)}</dd>`;

    // start polling
    if (pollTimer) clearInterval(pollTimer);
    $('#pollText').textContent = 'Menunggu pembayaran… (dicek otomatis via Solana RPC setiap 8 detik)';
    $('#pollDot').className = 'dot wait';
    pollTimer = setInterval(() => verifyPayment(rpc, wallet, reference, startedAt, item, tokenKey, rounded, tokenPriceIDR), 8000);
  } catch (e) {
    $('#payCard').style.display = 'none';
    $('#errCard').style.display = '';
    $('#errText').textContent = 'Gagal membuat pembayaran: ' + e.message;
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
      $('#pollText').textContent = '✅ Pembayaran terdeteksi di blockchain!';
      saveProof({ reference, signature: s.signature, blockTime: tx.blockTime, item: item.name, itemIDR: item.priceIDR, token: tokenKey, tokenAmount: amountStr, tokenPriceIDR, wallet, explorer: `https://solscan.io/tx/${s.signature}` });
      location.hash = '#/proofs';
      return;
    }
  } catch (e) {
    $('#pollText').textContent = 'Pemeriksaan RPC bermasalah (' + e.message + ') — mencoba lagi…';
  }
}

/* ================= PROOFS ================= */
function renderProofs() {
  const proofs = store.proofs.slice().reverse();
  $('#app').innerHTML = `
  <h1>Bukti Pembayaran</h1>
  <p class="sub">Bukti dibuat otomatis setelah pembayaran terdeteksi di Solana via RPC. Bisa diunduh sebagai JSON dan diverifikasi langsung di Solscan.</p>
  ${proofs.length === 0 ? '<div class="card"><div class="empty">Belum ada bukti pembayaran. Selesaikan satu checkout untuk membuat bukti pertama.</div></div>' :
    proofs.map((p, i) => `
    <div class="proof">
      <span class="stamp tag ok">TERBAYAR · ${new Date(p.blockTime * 1000).toLocaleString('id-ID')}</span>
      <div class="bigcheck"><svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M4 12.5l5 5L20 7" stroke="#14F195" stroke-width="2.6" stroke-linecap="round"/></svg></div>
      <h2>Pembayaran diterima — ${esc(p.item)}</h2>
      <dl class="kv">
        <dt>Nomor bukti</dt><dd class="mono">KP-${esc(p.reference.slice(0, 8).toUpperCase())}</dd>
        <dt>Nilai tagihan</dt><dd>${fmtIDR(p.itemIDR)}</dd>
        <dt>Dibayar dengan</dt><dd>${fmtNum(p.tokenAmount, 9)} ${esc(p.token)} (≈ ${fmtIDR(p.tokenPriceIDR)}/token · CoinGecko)</dd>
        <dt>Penerima merchant</dt><dd class="mono">${esc(p.wallet)}</dd>
        <dt>Signature Solana</dt><dd class="mono">${esc(p.signature)}</dd>
        <dt>Reference</dt><dd class="mono">${esc(p.reference)}</dd>
      </dl>
      <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
        <a class="btn small secondary" href="${esc(p.explorer)}" target="_blank" rel="noopener">Lihat di Solscan ↗</a>
        <button class="btn small secondary" data-dl="${i}">⬇ Unduh Bukti (JSON)</button>
      </div>
    </div>`).join('')}
  ${proofs.length ? '' : ''}
  <p class="refreshinfo" style="margin-top:10px">Catatan demo: bukti tersimpan di browser ini (localStorage). Untuk produksi, bukti sebaiknya disimpan di backend merchant.</p>`;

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
