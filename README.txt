Verselight (pemutar musik offline dengan lirik, Electron, Windows)

Butuh Node.js (https://nodejs.org, versi LTS).

Jalankan:
  npm install
  npm start

Bikin .exe portable (hasil di folder dist):
  npm run dist


FITUR

Pustaka     Tab Lagu, Album, Artis, Playlist. Pencarian dan favorit.
            Klik kanan sebuah lagu: putar berikutnya, tambah ke antrean atau playlist.
Antrean     Panel antrean: seret untuk mengubah urutan (atau Alt+panah atas/bawah),
            hapus satuan, kosongkan, simpan jadi playlist.
Audio       Equalizer 10 band, crossfade, kecepatan putar, sleep timer.
Lirik       Sinkron, editor, cari online (LRCLIB), geser timing, layar penuh.
            Lirik tersinkron tertanam (SYLT MP3, LRC di tag FLAC/OGG) ikut terbaca.
Tampilan    Warna aksen mengikuti cover, visualizer, karaoke.
Windows     Mini player, ikon tray, tombol di thumbnail taskbar, media keys.
            "Tutup ke tray" diaktifkan lewat klik kanan ikon tray (bawaannya mati).
Discord     Status "Listening to Verselight": judul, artis, progres, cover album
            (dicari lewat iTunes; bisa dimatikan di panel Audio & tampilan).
            Selalu dibuka memenuhi layar; ukuran saat di-restore diingat.


PINTASAN

  Spasi            putar / jeda
  Kiri / Kanan     mundur / maju 5 detik
  Atas / Bawah     volume
  Ctrl+Kiri/Kanan  lagu sebelumnya / berikutnya
  M                bisu
  Q                buka / tutup antrean
  Ctrl+F           cari
  F                layar penuh
  Esc              tutup panel / keluar layar penuh

  Di daftar pustaka (bila difokus lewat Tab; setelah klik mouse, Atas/Bawah tetap volume):
  Atas / Bawah     pindah baris (Kiri/Kanan juga di grid album), Home/End ke ujung
  Enter            putar / buka
  Shift+F10        menu lagu (favorit, antrean, playlist)
  Alt+Atas/Bawah   ubah urutan di antrean atau playlist


LIRIK

File .lrc dengan nama sama dengan lagunya (contoh: "Maroon 5 - Sugar.lrc") di folder
yang sama. Kalau tidak ada .lrc, dipakai lirik yang tertanam di file lagu
(yang tersinkron didahulukan). .lrc berencoding UTF-8, UTF-16, atau Windows-1252
dikenali otomatis.

Karaoke per kata akurat bila .lrc punya waktu per kata:
  [00:12.00]<00:12.00>Halo <00:12.80>dunia <00:13.50>
Kebanyakan lirik hanya punya waktu per baris; untuk itu warnanya diperkirakan dari
panjang kata ("Karaoke perkiraan", bisa dimatikan di panel Audio & tampilan).


DATA

Disimpan di %APPDATA%\lirik-player (folder musik, cache pustaka, playlist, thumbnail).
Favorit, antrean, dan pengaturan disimpan oleh aplikasi di folder yang sama.
Riwayat dengar (bahan laporan mingguan/bulanan/tahunan) ada di subfolder history,
satu file per bulan, dan tidak pernah dikirim ke mana pun.
Cover status Discord yang sudah ditemukan disimpan di discord-covers.json; saat fitur
itu aktif, nama artis dan album dikirim ke iTunes Search API untuk mencari cover.
Cover custom disimpan sebagai gambar di samping lagu; file lagunya tidak diubah.


SUSUNAN KODE

  main.js, preload.js   titik masuk proses utama dan jembatan ke UI
  src/main/             pustaka, lirik, cover, playlist, thumbnail, jendela & tray
  src/renderer/         tampilan dan pemutar
  assets/               ikon
