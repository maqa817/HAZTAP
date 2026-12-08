# HAZTAP ile yeni cihazda devam etmek

Bu depo web arayüzünü, Node sunucusunu, SQLite şemasını, mobil uygulamayı ve testleri içerir. Geliştirmede ana sayfa `http://127.0.0.1:4173/`, yönetim paneli `/admin`, şifre kurtarma sayfası `/sifre-yenile` yolundadır.

## İlk kurulum

1. Git ve Node.js 26 kur. GitHub'da özel depoya erişimi olan hesapla oturum aç.
2. Aşağıdaki komutlarla depoyu klonla ve bağımlılıkları yükle.

```sh
git clone https://github.com/maqa817/HAZTAP.git
cd HAZTAP
npm ci
```

3. Aynı Supabase projesi, yönetici hesabı ve pazar yeri verileriyle çalışmak için eski cihazdaki özel taşıma ZIP'ini ayrı bir klasöre aç. **İlk çalıştırmadan önce**, paketteki `.env` dosyasını ve `data` klasörünü yeni klonun köküne kopyala. Bunlar yalnızca boş bir klona geri yüklenmelidir. İki cihazda yapılan SQLite değişiklikleri birbirine otomatik olarak aktarılmaz.
4. Proje klasöründe aşağıdaki komutları çalıştır. Windows PowerShell betik kısıtlaması bildirirse `npm` yerine `npm.cmd` kullan.

```sh
npm test
npm run dev
```

5. Tarayıcıda `http://127.0.0.1:4173/` adresini aç. Supabase ile aynı hesabına giriş yap. E-posta bağlantılarında yeni bilgisayarda başlattığın isteğin son bağlantısını aynı tarayıcıda aç.

## Codex için kaldığımız yer

Yeni cihazdaki Codex'te klonladığın HAZTAP klasörünü proje olarak aç. Yeni sohbete şu mesajı ver:

> DEVIR.md dosyasını oku ve mevcut HAZTAP koduyla devam et. Önce son Git commit'ini ve testleri kontrol et. Bir sonraki isteğimi bu sürüm üzerinde uygula.

Eski konuşmanın ayrıntıları gerektiğinde özel taşıma paketindeki `SOHBET.md` dosyasını yeni sohbete ekleyebilirsin. Kullanıcının ilk tasarım metni pakette mevcutsa `ILK-ISTEK.txt` adıyla bulunur.

- Site dili AZ, RU veya EN olabilir. Öğretmen birden fazla öğretim bölümü seçebilir. Her grubun kendi öğretim dili vardır.
- Ana sayfa filtresiz açılır. 9. ve 11. sınıf sınav dersleri desteklenir. Son değişiklik Almanca, Fransızca, Arapça, Farsça ve Gürcücenin seçeneklerden kaldırılması ve Bakü metro filtresinin 3 istasyondan 10'a genişletilmesidir.
- Misafirler arama yapabilir. Öğrenciler öğretmene davet gönderir ve kabulden sonra yazışabilir. Profiller, gruplar, deneme dersleri, referanslar, bonuslar, VIP sıralaması ve yönetim ekranı mevcuttur.
- Supabase kimlik doğrulamayı yürütür. Platform verileri sunucunun SQLite dosyalarındadır. Yönetici yetkisi doğrulanmış Supabase kullanıcı kimliğiyle eşleşir.
- Genel yayına geçmeden önce e-posta gönderimi, alan adı ve yönlendirmeler, kalıcı veri diski ve geri yükleme doğrulanmalıdır. Ödeme paketleri ve sınav kodları yönetim panelinden girilir. Ayrıntılar için DEPLOYMENT.md dosyasına bak.

Web kodu `web/`, ortak model ve kataloglar `shared/`, API ve şema `server/`, mobil istemci `mobile/`, testler `tests/` altındadır. Web veya sunucu değişikliklerini doğrulamak için `npm run build` ve `npm test` çalıştır. Tarayıcı testleri `npm run test:browser` ile çalışır.
