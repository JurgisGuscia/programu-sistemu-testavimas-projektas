# Kokybės strategija

**Projektas:** Lietuvos renginių API
**Autorius:** Jurgis Guscia, PI24SN

## 1. Tikslas

Užtikrinti, kad sistema teisingai nuskaito renginius iš `kaveikti.lt`, išsaugo juos duomenų bazėje ir pateikia per REST API, o sutrikus išorinėms paslaugoms nenustoja veikti.

## 2. Rizikomis grįstas testavimas

Kritiškiausios dalys pasirinktos pagal gedimo tikimybę ir poveikį naudotojui.

| Nr. | Sistemos dalis | Tikimybė | Poveikis |
|---|---|---|---|
| 1 | Renginių nuskaitymas | Didelė | Didelis |
| 2 | Duomenų saugojimas ir atranka | Vidutinė | Didelis |
| 3 | Išorinės orų ir geokodavimo paslaugos | Didelė | Vidutinis |

### 2.1. Renginių nuskaitymas

**Komponentai:** `EventScraperService`, `EventFilterService`

**Rizika:** svetainė `kaveikti.lt` nepriklauso projektui. Pakeitus jos HTML struktūrą, nauji renginiai nebepasiekia duomenų bazės.

**Kaip testuojama** (unit testai, HTML ir `fetch` imituojami):

- nuorodų ir renginio duomenų išgavimas;
- aprašymas su eilučių lūžiais, kainų intervalas, renginys be kainos;
- nepavykusi užklausa į svetainę;
- jau išsaugotų renginių atmetimas.

**Patirtis:** projekto metu svetainė pasikeitė ir programa nebenuskaitė renginių, nors unit testai praėjo, nes naudojo seną HTML pavyzdį. Kodas ir testų duomenys atnaujinti.

**Likusi rizika:** testai su imituotu HTML svetainės pakeitimų neaptinka. Tai reikia periodiškai patikrinti rankiniu būdu paleidus programą.

### 2.2. Duomenų saugojimas ir atranka

**Komponentai:** `EventRepository`, `GeolocationRepository`

**Rizika:** dublikatai, neteisingai atrinkti būsimi renginiai, prarasti duomenys arba neprieinama duomenų bazė.

**Kaip testuojama:**

- unit testai: perduodami parametrai, eilučių pavertimas objektais, atvejai, kai įrašas nerandamas;
- API testai: tuščias sąrašas, neegzistuojantis renginys (404), duomenų bazės klaida (500 be vidinių detalių).

**Likusi rizika:** automatiniuose testuose duomenų bazė imituojama, todėl pačios SQL užklausos (pvz., `date >= CURDATE()`) su tikra duomenų baze netikrinamos.

### 2.3. Išorinės orų ir geokodavimo paslaugos

**Komponentai:** `WeatherForecastService`, `WeatherForecastFormatterService`, `GeocodingService`

**Rizika:** `Open-Meteo` ar `Positionstack` neatsako, grąžina klaidą arba neranda vietovės.

**Kaip testuojama:**

- unit testai: sėkmingas atsakymas, klaidos kodas, tinklo klaida, tuščias rezultatas, vietovardžio kodavimas URL;
- API testai: renginys pateikiamas ir tada, kai orų paslauga neveikia arba vietovė neturi koordinačių.

**Rasta klaida:** API testas parodė, kad renginio be koordinačių užklausa baigdavosi klaida 500. Klaida ištaisyta `EventController`.

## 3. Testų piramidė

| Lygis | Įrankis | Kiekis | Vykdoma CI | Paskirtis |
|---|---|---|---|---|
| Unit | Jest | 60 testų | Taip | Atskirų klasių logika |
| API | Jest + Supertest | 16 testų | Taip | HTTP kodai, atsakymų struktūra, antraštės, klaidos |
| Priėmimo (E2E) | Cucumber | 8 scenarijai | Ne | Veikiančios sistemos elgsena iš naudotojo pusės |

- **Unit testai** sudaro piramidės pagrindą: greiti ir nepriklausomi nuo tinklo bei duomenų bazės.
- **API testai** yra papildomas lygis. Jie kartu tikrina maršrutus, kontrolerį, repozitorijas ir servisus. Imituojami tik duomenų bazė ir išorinės paslaugos.
- **Priėmimo testai** leidžiami rankiniu būdu, nes reikalauja veikiančio serverio, tikros duomenų bazės ir keičia jos duomenis (patiktukų skaičių).
- **Atskiro integracinio lygio** su tikra duomenų baze nėra.
- **UI testų** nėra, nes sistema neturi naudotojo sąsajos.

## 4. Testavimo atvejų tipai

| Tipas | Pavyzdžiai |
|---|---|
| Sėkmingi (happy path) | Gaunamas renginių sąrašas, vienas renginys, pridedamas patiktukas |
| Ribiniai (edge cases) | Tuščias sąrašas, renginys be kainos, kainų intervalas, vietovė be koordinačių |
| Neigiami (negative cases) | Neteisingas ID (400), neegzistuojantis renginys (404), duomenų bazės ar išorinės paslaugos klaida |

## 5. Kokybės kriterijai

Pakeitimas laikomas tinkamu, kai:

- praeina visi unit ir API testai;
- eilučių, sakinių, šakų ir funkcijų padengimas yra ne mažesnis nei 70 %;
- automatiniai testai nenaudoja tikros duomenų bazės ir išorinių paslaugų;
- GitHub Actions vykdymas sėkmingas.

## 6. CI procesas

GitHub Actions ([ci.yml](.github/workflows/ci.yml)) kiekvieno `push` ir `pull request` metu įdiegia priklausomybes (`npm ci`), paleidžia testus su padengimo matavimu ir išsaugo padengimo ataskaitą. Nepraėjus testui arba padengimui nukritus žemiau 70 %, vykdymas pažymimas kaip nesėkmingas.

## 7. Kas netestuojama

- `server.js` (serverio paleidimas ir periodinis nuskaitymas) bei `config/db.js` (prisijungimas prie duomenų bazės).
- Trečiųjų šalių bibliotekos ir paslaugos.
- Našumas, apkrova ir saugumas.
