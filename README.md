# KOINPAY — Pay Anything with Solana

> **Long Tail: Trading & Financial Markets with CoinGecko Data** — Superteam Earn × CoinGecko API

KOINPAY adalah aplikasi pembayaran merchant yang memungkinkan pelanggan membayar barang menggunakan **SOL, USDC, atau token SPL yang didukung** — dengan harga dalam **Rupiah (IDR)** dan konversi real-time berdasarkan **CoinGecko API**.

🔗 **Live demo:** https://ws-7efc2cff6da4d76b.lightvela.site/

## Cara Kerja

```
Merchant set harga IDR → konversi CoinGecko real-time → QR Solana Pay
→ pelanggan scan & bayar (Phantom/Solflare) → merchant menerima USDC
→ bukti pembayaran otomatis (verifikasi on-chain via Solana RPC)
```

1. **Merchant menentukan harga dalam Rupiah** — daftarkan produk & harga IDR di Dashboard Merchant.
2. **Sistem menghitung konversi berdasarkan harga CoinGecko** — `/simple/price` (IDR & USD) untuk SOL/USDC/USDT/JUP/BONK, dan `/onchain/simple/price` untuk mint SPL custom apa pun.
3. **Pelanggan membayar melalui QR Solana Pay** — QR berisi *Solana Pay transfer request* resmi: `solana:<merchant>?amount=…&reference=…&spl-token=…&memo=…`. Scan dengan Phantom/Solflare, jumlah & tujuan sudah terisi otomatis.
4. **Merchant menerima USDC** — dana langsung ke wallet Solana merchant.
5. **Sistem membuat bukti pembayaran otomatis** — checkout mem-poll Solana RPC (`getSignaturesForAddress` + `getTransaction`) setiap 8 detik; transaksi yang membawa *reference* dari QR diterima, lalu dibuatkan bukti: nomor bukti, signature, link Solscan, nilai tagihan & nilai token, bisa diunduh sebagai JSON.

## Fitur Kunci

- **Harga IDR native** — merchant tidak perlu paham kripto; mata uang yang dia kenal.
- **Konversi akurat via CoinGecko** — harga IDR dan USD diambil bersamaan; kurs USD→IDR dihitung dari data CoinGecko itu sendiri.
- **Long-tail token support** — selain SOL/USDC, pelanggan bisa bayar dengan mint SPL apa pun yang terindeks CoinGecko (on-chain price endpoint).
- **Solana Pay standar** — reference 32-byte unik per transaksi ikut dalam transfer, sehingga verifikasi on-chain presisi (bukan tebak-tebakan transaksi).
- **Connect Wallet & bayar pakai saldo** — hubungkan Phantom/Solflare langsung di browser; aplikasi menampilkan saldo SOL & USDC dan bisa mengirim pembayaran in-app (SOL native dan SPL transfer antar-ATA, otomatis buat ATA merchant bila belum ada), tanpa scan QR.
- **Bukti pembayaran otomatis** — receipt on-chain terverifikasi + ekspor JSON, siap untuk rekonsiliasi merchant.

## Menjalankan

Static site — tidak butuh build step:

```bash
# opsi 1: buka langsung
open public/index.html

# opsi 2: serve lokal
npx serve public
```

Atau gunakan live demo di atas.

### Konfigurasi

Di **Dashboard Merchant** (`#/merchant`):

| Setting | Keterangan |
|---|---|
| Nama toko | Muncul di label Solana Pay QR |
| Wallet Solana | Alamat penerima pembayaran (settlement USDC) |
| RPC endpoint | Default `https://api.mainnet-beta.solana.com` |

Key CoinGecko API ada di `public/app.js` (konstanta `CG_KEY`) — ganti dengan key milikmu untuk produksi.

## Demo Flow (2 menit)

1. `#/merchant` — set nama toko + wallet, tambah produk (mis. *Kopi Susu Gula Aren — Rp25.000*).
2. `#/checkout` — pilih produk, pilih token (mis. SOL), klik **Buat QR Solana Pay** → lihat jumlah token hasil konversi CoinGecko.
4. Scan QR dengan Phantom/Solflare **atau klik Connect Wallet dan bayar pakai saldo** → kirim.
5. Halaman otomatis mendeteksi pembayaran (RPC polling / konfirmasi signature) → redirect ke `#/proofs`.
6. Bukti pembayaran muncul dengan signature + link Solscan + unduh JSON.

> **Catatan demo:** bukti pembayaran & data merchant disimpan di `localStorage` browser (demo). Untuk produksi, persist ke backend merchant.

## Tech Stack

- **Frontend:** Vanilla JS + HTML/CSS (tanpa framework, tanpa build)
- **Harga:** CoinGecko Pro API (`/simple/price`, `/onchain/*`)
- **Pembayaran:** Solana Pay transfer request URL + QR (qrcodejs)
- **Verifikasi:** Solana JSON-RPC (reference-based transaction matching)

## Lisensi

MIT
