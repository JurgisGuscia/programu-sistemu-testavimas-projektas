# Lietuvos renginių API

[![CI](https://github.com/JurgisGuscia/programu-sistemu-testavimas-projektas/actions/workflows/ci.yml/badge.svg)](https://github.com/JurgisGuscia/programu-sistemu-testavimas-projektas/actions/workflows/ci.yml)

REST API serveris, kuris nuskaito renginius iš `kaveikti.lt`, išsaugo naujus renginius duomenų bazėje ir pateikia juos su HATEOAS nuorodomis bei orų prognoze.

Programa sukurta antro kurso saityno paslaugų užduočiai, o šiame projekte papildyta testais, CI ir kokybės strategija ([QUALITY_STRATEGY.md](QUALITY_STRATEGY.md)).

## Komanda ir atsakomybės

| Narys | Grupė | Atsakomybės |
|---|---|---|
| Jurgis Guscia | PI24SN | Visas projektas: programos kūrimas, unit, API ir priėmimo testai, CI, dokumentacija |

## Pagrindinės funkcijos

- Renginių nuskaitymas paleidus serverį ir vėliau kas 10 minučių, praleidžiant jau išsaugotus.
- Būsimų renginių sąrašas su filtravimu pagal vietovę arba tipą.
- Vieno renginio informacija su orų prognoze.
- Patiktukų pridėjimas.
- Vietovių koordinačių išsaugojimas, kad geokodavimo paslauga nebūtų kviečiama pakartotinai.

| Metodas | Adresas | Paskirtis |
|---|---|---|
| GET | `/events` | Būsimi renginiai (filtrai `?location=Vilnius`, `?type=Koncertai`) |
| GET | `/events/{id}` | Vienas renginys su orų prognoze |
| PATCH | `/events/{id}/like` | Padidinti patiktukų skaičių |

API dokumentacija paleidus serverį: `http://localhost:3000/api-docs`.

## Aplinka ir įrankiai

| Įrankis | Versija |
|---|---|
| Node.js | 24.16.0 (CI naudoja 24) |
| npm | 9.9.4 |
| MariaDB (suderinama su MySQL) | 12.3.4 |
| Express | 5.2.1 |
| Jest | 30.4.2 |
| Supertest | 7.3.2 |
| Cucumber | 13.0.0 |

Išorinės paslaugos: [Positionstack](https://positionstack.com/) (geokodavimas, reikia API rakto) ir [Open-Meteo](https://open-meteo.com/) (orų prognozė).

## Diegimas

```bash
git clone https://github.com/JurgisGuscia/programu-sistemu-testavimas-projektas.git
cd programu-sistemu-testavimas-projektas
npm ci
```

Testams paleisti to pakanka: duomenų bazės ir `.env` failo nereikia.

## Programos paleidimas

1. Duomenų bazėje sukurkite lenteles:

```sql
CREATE TABLE events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  location VARCHAR(100) NOT NULL,
  date DATE NOT NULL,
  price VARCHAR(50) NOT NULL,
  type VARCHAR(100) NOT NULL,
  likes INT NOT NULL DEFAULT 0
);

CREATE TABLE geolocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  location VARCHAR(200) NOT NULL,
  latitude VARCHAR(100) NOT NULL,
  longitude VARCHAR(100) NOT NULL
);
```

2. Nukopijuokite `.env.example` į `.env` (`cp .env.example .env`) ir užpildykite:

```env
DB_HOST=
DB_PORT=3306
DB_NAME=
DB_USER=
DB_PASSWORD=
GEOCODING_API_KEY=
```

3. Paleiskite serverį:

```bash
npm start
```

## Testai

| Komanda | Ką paleidžia |
|---|---|
| `npm test` | Visus unit ir API testus |
| `npm run test:unit` | Unit testus (`tests/unit`) |
| `npm run test:api` | API testus (`tests/api`) |
| `npm run test:coverage` | Visus unit ir API testus su padengimo ataskaita |
| `npm run acceptance` | Cucumber priėmimo scenarijus (`tests/acceptance`) |

Padengimo ataskaita rodoma terminale, o HTML versija sukuriama faile `coverage/lcov-report/index.html`.

Priėmimo scenarijams reikia veikiančio serverio (`npm start` kitame terminale) ir tikros duomenų bazės. Jie naudoja renginį, kurio ID yra 115, ir padidina jo patiktukų skaičių.

## CI/CD

GitHub Actions ([ci.yml](.github/workflows/ci.yml)) paleidžia visus unit ir API testus su padengimo matavimu kiekvieno `push` ir `pull request` metu. Vykdymas nepavyksta, jei krenta bent vienas testas arba padengimas nesiekia 70 %.

**Sėkmingo vykdymo įrodymas:** [CI vykdymas Nr. 5](https://github.com/JurgisGuscia/programu-sistemu-testavimas-projektas/actions/runs/52717672543). Naujausią būseną rodo ženklelis dokumento viršuje.

**Nesėkmingo vykdymo pavyzdžiai:**

| Šaka | Kas pakeista | Rezultatas |
|---|---|---|
| [demo/failing-test](https://github.com/JurgisGuscia/programu-sistemu-testavimas-projektas/actions/runs/52717785296) | Neegzistuojančiam renginiui grąžinamas 200 vietoje 404 | Krenta 2 testai |
| [demo/low-coverage](https://github.com/JurgisGuscia/programu-sistemu-testavimas-projektas/actions/runs/52717765210) | Pridėtas kodas be testų | Testai praeina, bet funkcijų padengimas 67,5 % |

Paskutinis vietinis matavimas (79 testai):

| Eilutės | Sakiniai | Šakos | Funkcijos |
|---|---|---|---|
| 80,13 % | 80,8 % | 89,83 % | 70,12 % |

## Projekto struktūra

```text
src/
  config/         duomenų bazės prisijungimas
  controllers/    HTTP užklausų apdorojimas
  models/         duomenų modeliai
  repositories/   SQL užklausos
  routes/         API maršrutai
  services/       nuskaitymas, geokodavimas, orų prognozė
  app.js          Express programa
  server.js       serverio paleidimas
tests/
  unit/           unit testai
  api/            API testai
  acceptance/     Cucumber scenarijai
docs/openapi.yaml OpenAPI aprašas
.github/workflows/ci.yml
```
