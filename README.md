# Alfar Layout

Simulator 3D pabrik produksi ayam olahan dan penataan Air Blast Freezer (ABF), berbasis Vue 3, Vite, dan Three.js. Denah pabrik mengacu pada koordinat file layout produksi yang disediakan.

## Menjalankan lokal

Gunakan Node.js 20.19+ atau 22.12+ (disarankan Node.js 22 LTS).

```sh
npm ci
npm run dev
```

Buka URL yang ditampilkan Vite (default `http://localhost:5173`).

## Build dan deployment

```sh
npm ci
npm run build
npm run preview
```

`npm run preview` membuka hasil build untuk pemeriksaan lokal. Deploy folder `dist/` ke static hosting, misalnya Vercel, Netlify, atau web server sendiri. Pengaturan build untuk static hosting adalah `npm run build` dengan output `dist`. Path aset relatif mendukung hosting di subfolder.

## Navigasi pabrik

Karakter mulai di Ruang Ganti APD. Gunakan WASD untuk berjalan, E untuk menyamping, V untuk berganti TPP/FPP, dan M untuk membuka peta serta berpindah ruangan. Tekan F di dekat pintu ABF untuk membuka atau menutupnya. T/Q mengaktifkan tambah/hapus keranjang langsung di semua area pabrik, R memutar keranjang, dan Shift + tahan klik menjalankan bulk action. Pilih **Detail** pada ABF untuk mengatur evaporator atau membuka editor ABF. Tombol **Produksi** mengembalikan karakter ke pabrik.

Plafon ruang produksi 3,2 m. Ukuran ABF diatur pada `src/config/abf.js`; geometri ruangan lain dikalibrasi dari proporsi denah. Layout keranjang dan evaporator disimpan terpisah untuk ABF 1, ABF 2, dan ABF 3 di Local Storage.

## Struktur Atomic Design

- `src/components/atoms/` — tombol dasar.
- `src/components/molecules/` — pilihan ruangan, tipe dan warna keranjang.
- `src/components/organisms/` — viewer Three.js, menu ruangan, dan kontrol eksterior/interior.
- `src/components/templates/` — layout layar penuh.
- `src/pages/` — halaman pabrik dan editor ABF.
- `src/config/abf.js` — konfigurasi ukuran ABF, keranjang, dan warna.
- `src/config/factorySource.json` — koordinat ruangan, peralatan, dan bukaan dari denah referensi.
- `src/utils/factoryPlan.js` — konversi koordinat denah ke meter dan pembentukan segmen dinding.
- `src/assets/` — stylesheet aplikasi.
- `public/models/` — aset GLB opsional.

`Abf3dViewer-v2.vue` merupakan file sumber awal. Walkthrough pabrik berada di `src/components/organisms/FactoryViewer.vue` dan editor ABF di `src/components/organisms/Abf3dViewer.vue`.

## Model keranjang

Tambahkan `rabbit_2003.glb` dan `rabbit_2001.glb` ke `public/models/` untuk menggunakan model 3D asli. Viewer memakai geometri pengganti ketika model belum tersedia.
