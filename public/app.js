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
  <div class="card">
    <h2>👤 Akun Pelanggan — Hubungkan Wallet</h2>
    <div id="authBody"></div>
  </div>
  <div class="grid2">
    <div class="card">
      <h2>🧪 Quickstart Juri — uji dalam 2 menit</h2>
      <ol style="margin:8px 0 0 18px;font-size:.92rem">
        <li>Pasang <a href="https://phantom.app" target="_blank" rel="noopener">Phantom</a> di browser, atau gunakan aplikasi wallet di HP.</li>
        <li>Buka <b>Checkout</b> → pilih produk → <b>Buat QR Solana Pay</b>. Scan, atau <b>Connect Wallet → SOL Faucet → Bayar Sekarang pakai Saldo</b> — tanpa dana asli (Devnet).</li>
        <li>Pembayaran terdeteksi otomatis → <b>Bukti Pembayaran</b> muncul dengan signature + link Solscan + unduh JSON.</li>
        <li>Harga dalam Rupiah dikonversi real-time oleh CoinGecko — cek angka di info pembayaran.</li>
      </ol>
    </div>
    <div class="card">
      <h2>Mengapa CoinGecko × Solana wajib satu aplikasi?</h2>
      <p style="font-size:.92rem;margin-top:8px"><b>CoinGecko</b> memberi jembatan mata uang: merchant berpikir dalam Rupiah, pelanggan berpikir dalam SOL/USDC — tanpa CoinGecko, salah satu pihak harus menebak kurs dan pembayaran gagal adil.</p>
      <p style="font-size:.92rem;margin-top:8px"><b>Solana</b> memberi penyelesaian akhir: biaya <span class="mono">~0.000005 SOL</span>, finalitas detik, dan Solana Pay reference memungkinkan bukti pembayaran diverifikasi on-chain secara otomatis — bukti yang tidak bisa dipalsukan merchant maupun pelanggan.</p>
      <p style="font-size:.92rem;margin-top:8px">Hanya dengan keduanya bersama: <b>harga yang adil (CoinGecko) + penyelesaian yang pasti dan murah (Solana)</b>.</p>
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
  renderAuth();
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
      <label>Solana RPC endpoint (verifikasi pembayaran — kosongkan untuk default jaringan)</label>
      <input id="cfgRpc" class="mono" value="${esc(cfg.rpc || '')}" placeholder="otomatis sesuai jaringan">
      <label>Privy App ID (login email/Gmail pelanggan — buat gratis di dashboard.privy.io)</label>
      <input id="cfgPrivy" class="mono" value="${esc(cfg.privyAppId || '')}" placeholder="clxxxxxxxxxxxxxxxxxxxxxxx">
      <label>Jaringan</label>
      <select id="cfgNetwork">
        <option value="devnet" ${(cfg.network || 'devnet') === 'devnet' ? 'selected' : ''}>Devnet — demo/juri (transaksi nyata, tanpa dana asli)</option>
        <option value="mainnet" ${cfg.network === 'mainnet' ? 'selected' : ''}>Mainnet-beta — transaksi asli</option>
      </select>
      <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" id="saveCfg">Simpan Pengaturan</button>
        <button class="btn secondary" id="cfgAirdrop" style="display:${(cfg.network || 'devnet') === 'devnet' ? '' : 'none'}">💧 SOL Faucet untuk Merchant (Devnet)</button>
      </div>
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

  $('#cfgNetwork').onchange = () => { $('#cfgAirdrop').style.display = $('#cfgNetwork').value === 'devnet' ? '' : 'none'; };
  $('#saveCfg').onclick = () => {
    const wallet = $('#cfgWallet').value.trim();
    const network = $('#cfgNetwork').value;
    if (wallet && wallet.length < 32) { $('#cfgMsg').innerHTML = '<div class="alert err">Alamat wallet Solana tidak valid.</div>'; return; }
    store.cfg = { ...store.cfg, name: $('#cfgName').value.trim(), wallet, network, privyAppId: $('#cfgPrivy').value.trim(), rpc: $('#cfgRpc').value.trim() || NETS[network].rpc };
    $('#cfgMsg').innerHTML = `<div class="alert ok">Pengaturan tersimpan — jaringan: <b>${network.toUpperCase()}</b>.</div>`;
  };
  $('#cfgAirdrop').onclick = () => {
    const wallet = $('#cfgWallet').value.trim();
    if (!wallet || wallet.length < 32) { $('#cfgMsg').innerHTML = '<div class="alert err">Isi wallet merchant dulu.</div>'; return; }
    window.open('https://faucet.solana.com/?address=' + wallet, '_blank', 'noopener');
    $('#cfgMsg').innerHTML = '<div class="alert ok">💧 Faucet Devnet dibuka di tab baru — tempel wallet merchant, klik Continue, SOL masuk ±10 detik.</div>';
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
let payCtx = null;          // konteks pembayaran aktif (hasil generate QR)
const walletState = { provider: null, pubkey: null, connected: false };

function renderCheckout() {
  const cfg = store.cfg;
  const items = store.items;
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const preItem = parseInt(params.get('item') || '', 10);
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }

  $('#app').innerHTML = `
  <h1>Checkout Pelanggan</h1>
  <p class="sub">Pilih produk, pilih token pembayaran, lalu scan QR dengan wallet Solana (Phantom, Solflare, dsb). Jumlah dikunci dari harga CoinGecko saat QR dibuat — reference unik ikut dalam transaksi untuk verifikasi otomatis.</p>
  ${(cfg.network || 'devnet') === 'devnet' ? '<div class="alert ok">🧪 Mode <b>DEVNET</b> — semua pembayaran di halaman ini adalah transaksi nyata di Solana Devnet. Tidak punya dana? Connect wallet → klik <b>SOL Faucet</b>, atau penuhi harga tetap dikonversi real-time dari CoinGecko.</div>' : ''}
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
        ${(Object.entries(KNOWN_TOKENS).filter(([k]) => (cfg.network || 'devnet') === 'devnet' ? ['SOL'].includes(k) : true)).map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join('')}
        <option value="CUSTOM">Custom SPL (masukkan mint — uji token apa pun)</option>
      </select>
      <div id="customWrap" style="display:none">
        <label>Mint address token SPL</label>
        <input id="inMint" class="mono" placeholder="Mint address (base58)">
      </div>
      ${(cfg.network || 'devnet') === 'devnet' ? '<p class="refreshinfo">Mode Devnet: pembayaran dengan SOL (settlement test) atau mint SPL custom. USDC settlement asli aktif di mode Mainnet.</p>' : ''}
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
  <div class="card" id="walletCard">
    <h2>4 · Atau Bayar Langsung dengan Wallet Terhubung</h2>
    <p class="sub" style="margin-bottom:12px">Hubungkan Phantom / Solflare di browser ini dan bayar langsung menggunakan saldo — tanpa scan QR. Jumlah tetap dikunci dari harga CoinGecko dan reference ikut dalam transaksi.</p>
    <div id="walletBody"></div>
  </div>
  <div class="card" id="errCard" style="display:none"><div class="alert err" id="errText"></div></div>`;

  if (items.length === 0) { renderWallet(); return; }
  const updPrice = () => { $('#priceIDR').textContent = fmtIDR(items[+$('#selItem').value].priceIDR); };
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
      <dt>Produk</dt><dd>${esc(item.name)}</dd>
      <dt>Harga merchant</dt><dd><b>${fmtIDR(item.priceIDR)}</b></dd>
      <dt>Harga ${esc(tokenKey === 'CUSTOM' ? 'token' : tokenKey)}</dt><dd class="mono">≈ ${fmtIDR(tokenPriceIDR)} / token <span class="tag info">CoinGecko</span></dd>
      <dt>Jumlah dibayar</dt><dd><b>${fmtNum(rounded, decimals)} ${esc(tokenKey === 'CUSTOM' ? 'token' : tokenKey)}</b></dd>
      <dt>Penerima (merchant)</dt><dd class="mono">${esc(wallet)}</dd>
      <dt>Settlement</dt><dd>${network === 'devnet' ? 'SOL (settlement test di Devnet) — mode Mainnet: USDC' : 'USDC (merchant menerima langsung)'}</dd>
      <dt>Jaringan</dt><dd><span class="tag ${network === 'devnet' ? 'warn' : 'ok'}">${network.toUpperCase()}</span> ${esc(NETS[network].label)}</dd>
      <dt>Reference</dt><dd class="mono">${esc(reference)}</dd>`;

    // start polling
    if (pollTimer) clearInterval(pollTimer);
    $('#pollText').textContent = 'Menunggu pembayaran… (dicek otomatis via Solana RPC setiap 8 detik)';
    $('#pollDot').className = 'dot wait';
    pollTimer = setInterval(() => verifyPayment(rpc, wallet, reference, startedAt, item, tokenKey, rounded, tokenPriceIDR), 8000);
    payCtx = { rpc, wallet, reference, startedAt, item, tokenKey, rounded, decimals, mint, priceIDR: item.priceIDR, tokenPriceIDR, network };
    renderWallet();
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
      <span class="tag ok">TERHUBUNG</span>
      ${authState.solana ? `<div style="margin-top:8px">Wallet Solana (extension): <b class="mono">${esc(authState.solana)}</b></div>` : ''}
      ${authState.privy ? `<div style="margin-top:8px">Login via email: <b>${esc(authState.privy.email)}</b><br>Embedded Solana wallet (Privy): <b class="mono">${esc(authState.privy.address)}</b></div>` : ''}
      <div style="margin-top:12px"><button class="btn small secondary" id="authOut">Keluar</button></div>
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
      <button class="btn" id="authSolBtn">🔌 Connect Solana Wallet${solProv ? '' : ' (pasang Phantom)'}</button>
      <button class="btn secondary" id="authPrivyBtn">📧 Login dengan Gmail (Privy)</button>
    </div>
    <div id="authExtra" style="margin-top:10px"></div>
    ${msg ? `<div class="alert ${cls || 'err'}" style="margin-top:10px">${esc(msg)}</div>` : ''}
    <p class="refreshinfo" style="margin-top:10px">Wallet extension (Phantom/Solflare) atau wallet embedded via email Gmail — dua-duanya langsung punya alamat Solana untuk membayar merchant.</p>`;

  $('#authSolBtn').onclick = async () => {
    try {
      const prov = getWalletProvider();
      if (!prov) { renderAuth('Tidak ada wallet terdeteksi. Pasang Phantom di browser ini, atau login dengan Gmail untuk dapat wallet embedded.'); return; }
      const res = await prov.connect();
      const pk = res.publicKey?.toString?.() || prov.publicKey.toString();
      authState.solana = pk;
      renderAuth(null, 'ok');
    } catch (e) { renderAuth('Koneksi dibatalkan: ' + (e.message || e)); }
  };
  $('#authPrivyBtn').onclick = () => renderPrivyEmail();
}

function renderPrivyEmail() {
  const cfg = store.cfg;
  const appId = cfg.privyAppId || PRIVY_APP_ID;
  if (!appId) {
    renderAuth('Privy App ID belum diatur. Isi di Dashboard Merchant → Pengaturan Toko (buat gratis di dashboard.privy.io, lalu tambahkan domain situs ini ke allowed origins).');
    return;
  }
  $('#authExtra').innerHTML = `
    <label>Email (Gmail)</label>
    <input id="privyEmail" type="email" placeholder="nama@gmail.com">
    <button class="btn small" id="privySend" style="margin-top:10px">Kirim Kode OTP</button>
    <div id="privyStep2"></div>`;
  $('#privySend').onclick = async () => {
    const email = $('#privyEmail').value.trim();
    if (!email.includes('@')) { $('#privyStep2').innerHTML = '<div class="alert err">Email tidak valid.</div>'; return; }
    try {
      $('#privyStep2').innerHTML = '<div class="alert info">Mengirim kode OTP…</div>';
      const { privy } = await loadPrivy(appId);
      await privy.auth.email.sendCode(email);
      $('#privyStep2').innerHTML = `
        <div class="alert info">Kode OTP dikirim ke <b>${esc(email)}</b> — cek inbox (atau folder spam).</div>
        <label>Kode OTP (6 digit)</label>
        <input id="privyCode" inputmode="numeric" placeholder="123456">
        <button class="btn small" id="privyVerify" style="margin-top:10px">Verifikasi & Masuk</button>`;
      $('#privyVerify').onclick = verifyPrivy;
    } catch (e) {
      $('#privyStep2').innerHTML = '<div class="alert err">Gagal kirim OTP: ' + esc(e.message || e) + ' — pastikan domain situs ini ditambahkan ke allowed origins di dashboard Privy.</div>';
    }
  };
}

async function verifyPrivy() {
  const cfg = store.cfg;
  const email = $('#privyEmail').value.trim();
  const code = $('#privyCode').value.trim();
  try {
    $('#privyStep2').innerHTML = '<div class="alert info">Memverifikasi kode…</div>';
    const { privy, mod } = await loadPrivy(cfg.privyAppId || PRIVY_APP_ID);
    const session = await privy.auth.email.loginWithCode(email, code, undefined, { solana: { createOnLogin: 'users-without-wallets' } });
    let user = session.user;
    let wallet = mod.getUserEmbeddedSolanaWallet?.(user);
    if (!wallet) {
      $('#privyStep2').innerHTML = '<div class="alert info">Membuat embedded Solana wallet…</div>';
      const res = await privy.embeddedWallet.createSolana();
      if (res?.user) user = res.user;
      wallet = mod.getUserEmbeddedSolanaWallet?.(user) || (res?.wallet ?? null);
    }
    const address = wallet?.address || wallet?.address?.toString?.() || '';
    if (!address) throw new Error('Wallet embedded belum siap — coba lagi.');
    authState.privy = { email, address };
    localStorage.setItem('koinpay_privy_session', JSON.stringify(authState.privy));
    renderAuth(null, 'ok');
  } catch (e) {
    $('#privyStep2').innerHTML = '<div class="alert err">Login gagal: ' + esc(e.message || e) + '</div>';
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
    body.innerHTML = '<div class="alert info">Pustaka @solana/web3.js belum termuat (butuh koneksi internet ke CDN). Pembayaran via QR tetap tersedia.</div>';
    return;
  }
  if (!prov) {
    body.innerHTML = '<div class="alert info">Tidak ada wallet Solana terdeteksi di browser. Pasang <a href="https://phantom.app" target="_blank" rel="noopener">Phantom</a> atau <a href="https://solflare.com" target="_blank" rel="noopener">Solflare</a>, atau gunakan QR di atas dengan aplikasi wallet di HP.</div>';
    return;
  }

  if (!walletState.connected) {
    body.innerHTML = `<button class="btn" id="connectBtn">🔌 Connect Wallet</button><div id="walletMsg">${msg ? `<div class="alert ${cls || 'err'}">${esc(msg)}</div>` : ''}</div>`;
    $('#connectBtn').onclick = connectWallet;
    return;
  }

  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <div>
        <span class="tag ok">TERHUBUNG</span> <b class="mono" id="walletAddr">${esc(walletState.pubkey.toString())}</b>
      </div>
      <button class="btn small secondary" id="discBtn">Putuskan</button>
    </div>
    <div id="walletBalances" style="margin-top:12px;font-size:.9rem"><span class="skeleton"></span></div>
    <div id="walletMsg">${msg ? `<div class="alert ${cls || 'err'}">${esc(msg)}</div>` : ''}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn" id="payNowBtn" ${payCtx ? '' : 'disabled'}>💳 Bayar Sekarang pakai Saldo</button>
      ${(payCtx?.network || netOf(store.cfg).network || 'devnet') === 'devnet' ? '<button class="btn secondary" id="airdropBtn">💧 SOL Faucet (Devnet)</button>' : ''}
    </div>
    ${(payCtx?.network || netOf(store.cfg).network || 'devnet') === 'devnet' ? `<p class="refreshinfo">Mode Devnet: transaksi nyata di testnet, tanpa dana asli. Butuh SOL? Klik faucet di atas (RPC faucet Devnet sudah ditutup, jadi buka faucet web resmi). Butuh token lain? Buat/ambil mint lalu uji via opsi Custom SPL.</p>` : ''}
    ${payCtx ? '' : '<p class="refreshinfo">Buat QR pembayaran dulu (langkah 3) untuk mengunci jumlah & reference, lalu bayar di sini.</p>'}`;

  $('#discBtn').onclick = () => { try { prov.disconnect?.(); } catch {} walletState.connected = false; walletState.pubkey = null; renderWallet(); };
  $('#payNowBtn')?.addEventListener('click', () => payWithWallet());
  $('#airdropBtn')?.addEventListener('click', () => {
    window.open('https://faucet.solana.com/?address=' + walletState.pubkey.toString(), '_blank', 'noopener');
    renderWallet('Faucet Devnet dibuka di tab baru — tempel address wallet-mu, klik Continue, SOL masuk dalam ±10 detik. Setelah itu kembali dan klik Bayar Sekarang.', 'ok');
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
    renderWallet('Koneksi wallet dibatalkan: ' + e.message);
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
    el.innerHTML = `Saldo: <b>${fmtNum(sol, 5)} SOL</b>${usdcHtml}`;
  } catch (e) {
    el.innerHTML = `<span style="color:var(--warn)">Gagal memuat saldo: ${esc(e.message)}</span>`;
  }
}

async function payWithWallet() {
  const prov = walletState.provider;
  if (!prov || !payCtx || !walletLibsReady()) return;

  if (payCtx.tokenKey === 'CUSTOM') {
    renderWallet('Pembayaran in-app mendukung SOL & token bawaan. Untuk token SPL custom, gunakan QR (scan dari wallet).');
    return;
  }

  try {
    $('#walletMsg').innerHTML = '<div class="alert info">Membangun transaksi…</div>';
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
      if (bal < need) throw new Error(`Saldo SOL tidak cukup (butuh ±${fmtNum(Number(need) / 1e9, 5)} SOL, saldo ${fmtNum(Number(bal) / 1e9, 5)} SOL).`);
    }

    const { blockhash, lastValidBlockHeight } = await rpcCall(payCtx.rpc, 'getLatestBlockhash', []);
    tx.recentBlockhash = blockhash; tx.feePayer = payer;

    $('#walletMsg').innerHTML = '<div class="alert info">Menunggu persetujuan di wallet…</div>';
    let sig;
    if (prov.signAndSendTransaction) {
      const res = await prov.signAndSendTransaction(tx);
      sig = res.signature;
    } else {
      const signed = await prov.signTransaction(tx);
      const raw = signed.serialize();
      sig = await rpcCall(payCtx.rpc, 'sendTransaction', [raw.toString('base64'), { encoding: 'base64' }]);
    }

    $('#walletMsg').innerHTML = '<div class="alert info">Transaksi terkirim — mengonfirmasi di blockchain…</div>';
    const ok = await confirmSignature(payCtx.rpc, sig, lastValidBlockHeight);
    if (!ok) throw new Error('Konfirmasi belum tercapai / transaksi gagal.');

    $('#walletMsg').innerHTML = '<div class="alert ok">✅ Pembayaran terkonfirmasi!</div>';
    saveProof({ reference: payCtx.reference, signature: sig, blockTime: Math.floor(Date.now() / 1000), item: payCtx.item.name, itemIDR: payCtx.priceIDR, token: payCtx.tokenKey, tokenAmount: payCtx.rounded, tokenPriceIDR: payCtx.tokenPriceIDR, wallet: payCtx.wallet, explorer: `https://solscan.io/tx/${sig}`, via: 'in-app wallet' });
    location.hash = '#/proofs';
  } catch (e) {
    renderWallet('Pembayaran gagal: ' + (e.message || e));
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
