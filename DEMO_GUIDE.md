# KOINPAY — Panduan Video Demo (script 2–3 menit)

Rekam layar dengan urutan berikut. Teks di [kurung siku] adalah naskah narasi.

## 0. Persiapan sebelum rekam

- [ ] Buka live demo: https://ws-7efc2cff6da4d76b.lightvela.site/
- [ ] Siapkan Phantom/Solflare di HP (mainnet) dengan sedikit SOL/USDC.
- [ ] Atur wallet merchant di `#/merchant` ke wallet yang akan kutek menerima dana.
- [ ] Tambah 2–3 produk di `#/merchant` (biar daftar kelihatan hidup).
- [ ] Tutup tab lain, zoom 100–125%.

## 1. Intro & masalah (0:00–0:25)

Buka `#/` (Beranda).

> [“Merchant kecil Indonesia masih takut terima kripto: harga naik-turun, alamat panjang, dan sulit bukti transaksi. KOINPAY menyelesaikan tiga-tiganya. Merchant cukup tahu satu hal: harga dalam Rupiah.”]

Tunjukkan 5 langkah alur di beranda sebentar.

## 2. Dashboard merchant (0:25–0:55)

Buka `#/merchant`.

> [“Merchant menentukan harga dalam Rupiah. Saya tambahkan produk: Kopi Susu Gula Aren, dua puluh lima ribu rupiah. Wallet Solana penerima USDC juga diatur di sini.”]

Tambahkan satu produk secara live (ketik, klik Tambah).

## 3. Checkout + konversi CoinGecko (0:55–1:30)

Buka `#/checkout`.

> [“Pelanggan pilih produk dan token pembayaran — SOL, USDC, USDT, JUP, BONK, atau mint SPL apa pun yang terindeks CoinGecko. Jumlah token dihitung real-time dari harga CoinGecko: dua puluh lima ribu rupiah itu sama dengan… jumlah SOL ini. Kurs USD→IDR juga dihitung dari data CoinGecko sendiri.”]

Zoom ke bagian “Harga token ≈ IDR/token · CoinGecko” dan “Jumlah dibayar”.

## 4. Bayar via QR Solana Pay (1:30–2:10)

> [“Klik Buat QR Solana Pay. QR ini standar Solana Pay — jumlah dan tujuan sudah terkunci, plus reference unik untuk verifikasi.”]

- Klik **Buat QR Solana Pay**, tunjukkan QR.
- Scan dengan HP (split screen / picture-in-picture), kirim dari Phantom/Solflare.
> [“Pelanggan scan, cek jumlah, bayar. Selesai — dia tidak perlu tahu kurs, tidak perlu ketik alamat.”]

## 5. Bukti pembayaran otomatis (2:10–2:45)

Tunggu polling mendeteksi (maksimal ±8 detik setelah konfirmasi di-chain) → halaman otomatis pindah ke `#/proofs`.

> [“Begitu pembayaran masuk, sistem memverifikasi lewat Solana RPC — transaksi yang membawa reference dari QR diterima otomatis. Merchant langsung dapat bukti pembayaran: signature, link Solscan, nilai tagihan dan nilai token, dan bisa diunduh JSON untuk rekonsiliasi.”]

- Tunjukkan bukti, klik **Lihat di Solscan**.
- Klik **Unduh Bukti (JSON)**, buka isinya sebentar.

## 6. Closing (2:45–3:00)

> [“KOINPAY: harga dalam Rupiah, konversi CoinGecko, bayar apa saja via Solana Pay QR, merchant terima USDC, bukti pembayaran otomatis. Kode sumber ada di GitHub — terima kasih!”]

Tampilkan GitHub repo dan link live demo.

## Tips

- Kalau verifikasi lambat karena konfirmasi chain, lanjut narasi dulu, jangan diem — snapshot bukti dari run sebelumnya bisa jadi cadangan.
- Rekam frame URL browser di awal supaya link live demo & repo terlihat jelas.
- Boleh tambah b-roll logo CoinGecko & Solana di intro/outro.
