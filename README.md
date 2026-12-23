# Sektör Bitti

**Oyna:** https://yunusburkut.github.io/sektorbitti/

Helikopterden game jam taradığın hiciv oyunu. Three.js r187, derleme adımı yok.

- **Kontroller:** sol tık tara, sağ tık yaklaş, `1` bomba, `2` roketatar, boşluk gözün dönsün, `A`/`D` helikopteri kaydır, `Esc` dur.
- **Yerelde açmak:** bu klasörde `npx serve .` çalıştır, yazdığı adresi aç. `index.html` dosyasına çift tıklamak yetmez, tarayıcı ES module'ları `file://` üzerinden yüklemez.
- **Yayınlamak:** `index.html` içindeki tüm `v=` sayılarını bir artır, `main`'e push et, GitHub Pages siteyi kendisi günceller.
- **Replik eklemek:** `js/lines.js`.
- **Zorluk:** `js/main.js` içindeki "Denge ayarları".
- **Kendi müziğin:** dosyayı buraya koy, adını `js/audio.js` içindeki `MUSIC_FILE` değerine yaz. Yayın hakkı sende olan bir parça kullan.

Three.js MIT lisanslıdır, metni `vendor/THREE-LICENSE.txt` içinde. Yazı tipi Saira, Google Fonts'tan yüklenir (OFL).
