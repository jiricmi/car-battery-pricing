# Research: best-known charging network Operators in CZ and Europe

Answers issue #69 (child of #68). Researched 2026-12-19.

**Question.** Which charging network Operators are best known in Czechia, and
which big European ones are worth adding, so that the built-in Operator list
covers almost every Public Session?

**Short answer.** Seven Czech Operators run ~80 % of all public charging points
in CZ: ČEZ, PRE, E.ON, innogy, Tesla, Teplárny Brno and Lidl. Add the
fuel-station networks (Shell, MOL, ORLEN) and Ionity and the share reaches ~86 %
of points in the official MPO register. Big pan-European networks that do not
operate in CZ (Allego, Fastned, GreenWay, EnBW, Powerdot, ...) only matter for
trips abroad; Ionity and Tesla cover most of those too. Recommended list at the
end.

## Primary source: the MPO register

The Ministry of Industry and Trade (MPO) keeps the official list of publicly
accessible charging stations (§ 6 of Act No. 311/2006 Sb.). The latest file,
**state as of 31 Aug 2026, published 18 Sep 2026**, lists 3,738 stations with
6,527 charging points, of which 2,801 are above 22 kW.

- File: <https://mpo.gov.cz/assets/cz/energetika/statistika/statistika-a-evidence-cerpacich-a-dobijecich-stanic/2026/9/Seznam_verDS_2026_08_31_v00.xlsx>
- Notice (mirror of the MPO announcement): <https://zpravy.kurzy.cz/875250-seznam-verejne-pristupnych-dobijecich-stanic-18-9-2026/>

I aggregated the file by its `Provozovatel` (operator) column. 211 distinct
legal entities appear, but the distribution has a very long tail: most have
1 to 5 stations (car dealers, hotels, municipalities).

Caveats:

- The register is self-reported by operators, so it lags behind the operators'
  own press numbers (e.g. ČEZ, Teplárny Brno report more).
- MPO counts a "station" as one charging post (stojan), not a site. A
  Supercharger site with 12 stalls is 12 stations.
- "Sites" below are distinct street + municipality pairs, my approximation.

| # | Operator entity in MPO (CPO ID) | Stations | Points | Sites |
|---|---|---:|---:|---:|
| 1 | ČEZ, a. s. (CEZ) | 1,045 | 1,906 | 502 |
| 2 | Pražská energetika, a.s. (PRE) | 927 | 1,624 | 567 |
| 3 | E.ON, three entities combined: E.ON Drive Infrastructure CZ (UFC) 294 / 585; E.ON Česká republika (EON) 125 / 277; E.ON Energie (EON) 50 / 100 | 469 | 962 | 282 |
| 4 | innogy Energo, s.r.o. (INN) | 231 | 388 | 112 |
| 5 | Tesla Czech Republic, s.r.o. (TSL) | 120 | 120 | 12 |
| 6 | Teplárny Brno, a.s. (TBR) | 116 | 229 | 83 |
| 7 | Lidl Česká republika s.r.o. (LDL) | 86 | 179 | 86 |
| 8 | ELEKTRO-PROJEKCE s.r.o. (ETP) | 76 | 80 | 36 |
| 9 | Shell Czech Republic a.s. (TNM) | 47 | 76 | 24 |
| 10 | IONITY GmbH, odštěpný závod (IOY) | 40 | 42 | 9 |
| 11 | MOL Česká republika, s.r.o. (MOL) | 33 | 66 | 29 |
| 12 | ORLEN Unipetrol RPA s.r.o. (ORL) | 31 | 34 | 6 |
| 13 | Chargee infrastructure + Chargee eMobility (777) | 33 | 45 | 24 |
| — | everything else (~195 entities) | ~490 | ~780 | — |

Rows 1 to 7 plus Shell, Ionity, MOL and ORLEN: **3,145 of 3,742 stations (84 %)
and 5,626 of 6,533 points (86 %)**. Rows ELEKTRO-PROJEKCE and Chargee add
~2 % more; the rest is a tail of tiny operators the "Jiný" free-text option
has to cover.

None of these appear in the register as operators: Kaufland, Tesco, Billa,
Penny, OMV, GreenWay, Allego, Fastned, EVN, Powerdot, Eleport, EnBW. (Some of
them host chargers run by one of the Operators above; see below.)

## Czech Operators, one by one

### ČEZ

- **Brand shown:** "ČEZ" on the charger; the customer app and card are
  **futurego** (ČEZ's e-mobility service, launched May 2020).
- **Company:** ČEZ, a. s.
- **Size:** largest network in CZ. 1,000th stand opened 2 Feb 2026; target
  more than 1,250 stands by end of 2026. MPO: 1,045 stations / 1,906 points.
- **Notes:** also runs chargers at retail partners (Tesco: 63 stands at 18
  sites as of 31 Mar 2026; some Kaufland and MOL sites). Users may say
  "futurego" instead of ČEZ; the Operator is still ČEZ.
- Sources: [ČEZ press release, 4 Feb 2026](https://www.cez.cz/nextcez/cs/pro-media/tiskove-zpravy/cez-jako-prvni-v-ceske-republice-spustil-1000.-dobijeci-stojan-pro-elektromobily-231579);
  [ČEZ futurego app](https://www.cez.cz/nextcez/cs/pro-media/tiskove-zpravy/cez-ma-pro-ridice-elektroaut-novou-generaci-aplikace-futurego.-prinasi-snadnejsi-dobijeni-a-vice-funkci-209407);
  [Tesco and ČEZ](https://www.cez.cz/udrzitelnost-a-etika/cs/novinky/tesco-a-cez-spolecne-postavili-pres-60-dobijecek-pro-elektroauta.-behem-3-let-pribudou-desitky-dalsich-233265).

### PRE (PRE POINT)

- **Brand shown:** **PRE POINT** network (older spelling "PREpoint"); app
  **PRE.Charge** (built with SMATRICS).
- **Company:** Pražská energetika, a.s.
- **Size:** second largest. 928 stations at mid-2026, 1,468 points, over 74 %
  in Prague. MPO: 927 stations / 1,624 points (most sites of any operator, 567).
- **Notes:** PRE builds and runs the chargers at **OMV** fuel stations (joint
  company PRO EMV s.r.o.; 113 more ultra-fast chargers at OMV by 2030) and at
  selected **Billa** stores. So "OMV" is not a separate Operator in CZ.
- Sources: [PRE press release H1 2026](https://www.pre.cz/Files/profil-spolecnosti/media/tiskove-zpravy/v-prvnim-pololeti-pribylo-v-siti-pre-point-32-verejnych-dobijecich-stanic-spotreba-mezirocne-vzrostla-o-45-pocet-unikatnich-transakci-o-40/);
  [PRE and OMV press release](https://www.pre.cz/Files/profil-spolecnosti/media/tiskove-zpravy/omv-ceska-republika-a-prazska-energetika-prohlubuji-spolupraci-na-rozsireni-infrastruktury-pro-ultrarychle-dobijeni-elektromobilu);
  [electrive, 27 Jun 2025](https://www.electrive.com/2025/06/27/omv-and-prazska-energetika-expand-fast-charging-network-in-the-czech-republic);
  [PRE.Charge app](https://apps.apple.com/cz/app/pre-charge/id1542311679).

### E.ON (E.ON Drive)

- **Brand shown:** **E.ON Drive** (network and app).
- **Company:** E.ON Drive Infrastructure CZ s.r.o. builds and runs the public
  network; older stations are still registered under E.ON Česká republika and
  E.ON Energie.
- **Size:** 1,016 public points at 279 sites (mid-Nov 2026); 831 points at 246
  sites at end of 2025. MPO (three entities): 469 stations / 962 points.
- **Notes:** builds chargers at **Kaufland** stores in CZ (2023 agreement;
  1,000th point opened at Kaufland České Budějovice) and at Penny. So
  "Kaufland" is not a separate Operator in CZ.
- Sources: [fdrive, 24 Nov 2026](https://fdrive.cz/clanky/eon-uz-ma-v-cesku-pres-tisic-dobijecich-bodu-a-planuje-stovky-dalsich-18047);
  [fdrive, E.ON at Penny](https://fdrive.cz/clanky/eon-zprovoznil-u-penny-marketu-v-ceskych-budejovicich-dalsi-dobijeci-stanice-11190);
  [electrive, 28 Aug 2023](https://electrive.com/2023/08/28/e-on-to-build-charging-stations-at-czech-kaufland-locations);
  [ČTK, 19 Jul 2026](https://www.ceskenoviny.cz/zpravy/provoz-dobijecich-stanic-v-pololeti-stoupl-o-desitky-procent-vznikly-dalsi-stanice/2852607).

### innogy (correction to the ticket's "innogy → E.ON")

- **Brand shown:** **innogy**; app **innogy Charge**.
- **Company:** innogy Energo, s.r.o., part of innogy Česká republika, owned
  since 30 Oct 2020 by Hungary's **MVM Group**.
- **Size:** 348 points, 408 once the sites under construction open (H1 2026).
  MPO: 231 stations / 388 points.
- **Rebrand note:** in CZ, innogy did **not** become E.ON. E.ON bought the
  German innogy SE in 2019, but the EU made it sell the Czech retail business,
  which went to MVM and still trades as innogy. Keep **innogy and E.ON as two
  separate Operators**.
- Sources: [oenergetice, 30 Oct 2020](https://oenergetice.cz/spolecnosti/madarska-mvm-group-je-ode-dneska-vlastnikem-innogy-v-cr);
  [European Commission, 27 Oct 2020](https://commission.europa.eu/news-and-media/news/mergers-commission-clears-acquisition-icr-mvm-2020-10-27_en);
  [MVM, 1 Jul 2025](https://mvm.hu/en/Media/MediaTartalmak/Hirek/20250701_innogy_CNG_felvasarlas);
  [ČTK, 19 Jul 2026](https://www.ceskenoviny.cz/zpravy/provoz-dobijecich-stanic-v-pololeti-stoupl-o-desitky-procent-vznikly-dalsi-stanice/2852607);
  [innogy Charge app](https://apps.apple.com/cz/app/innogy-charge/id6463896678?l=cs).

### Tesla Supercharger

- **Brand shown:** **Tesla Supercharger**; Tesla app.
- **Company:** Tesla Czech Republic, s.r.o.
- **Size in CZ:** MPO: 12 sites / 120 stalls (150 to 250 kW).
- **Europe:** about 85,000 stalls at 9,000+ sites worldwide (Oct 2026,
  secondary report of Tesla's figure). Many European sites are also open to
  other cars through the Tesla app. tesla.com refused automated access, so
  these figures are not verified first-hand.
- Sources: MPO register;
  [Tesla North, 2 Oct 2026](https://teslanorth.com/2026/10/02/tesla-supercharger-85000-stalls-9000-sites).

### Teplárny Brno

- **Brand shown:** **Teplárny Brno** / "E-mobilita TB"; app **E-mobilita TB**.
- **Company:** Teplárny Brno, a.s. (city-owned heating utility).
- **Size:** 145+ stations with 286 points (June 2026); largest operator in
  Brno and South Moravia; target 500 stations by 2030. MPO: 116 / 229.
- **Note:** regional, but in the top 7 nationally. Worth including.
- Sources: [Teplárny Brno presentation, 11 Jun 2026](https://mzp.gov.cz/system/files/2026-06/OSFN_Rozvoj_dobijeci_site_v_Brne_Petr_Benes_Teplarny_Brno_20260611.pdf);
  [E-mobilita TB app](https://apps.apple.com/app/id6762034277).

### Lidl

- **Brand shown:** **Lidl**; charging through the **Lidl Plus** app.
- **Company:** Lidl Česká republika s.r.o.
- **Size:** MPO: 86 sites / 179 points, all above 22 kW.
- Sources: MPO register;
  [MediaGuru](https://www.mediaguru.cz/lidl-instaluje-u-prodejen-rychlonabijeci-stanice).

### Shell Recharge

- **Brand shown:** **Shell Recharge**.
- **Company:** Shell Czech Republic a.s.
- **Size:** MPO: 24 sites / 76 points, DC only (at Shell fuel stations,
  launched 2023).
- **Note:** "Shell Recharge" is also an eMSP app/card abroad, but in CZ Shell
  runs its own chargers, so it is a real Operator here.
- Sources: MPO register;
  [fdrive, 11 Jul 2023](https://fdrive.cz/clanky/shell-v-cesku-odstartuje-vlastni-sluzbu-nabijeni-elektromobilu-10926).

### Ionity

- **Brand shown:** **IONITY**.
- **Company:** IONITY GmbH (Czech branch), a joint venture of car makers.
- **Size:** CZ: 9 sites / 40 HPC chargers, up to 350 kW (MPO). Europe:
  935 locations in 24 countries (ionity.eu, Dec 2026).
- Sources: MPO register; [ionity.eu](https://www.ionity.eu/).

### MOL (MOL Plugee)

- **Brand shown:** **MOL Plugee** (network and app).
- **Company:** MOL Česká republika, s.r.o. (MOL Group).
- **Size:** MPO: 29 sites / 66 points at MOL fuel stations. Some MOL sites
  also host ČEZ or E.ON chargers.
- Sources: MPO register; [molplugee.cz](https://www.molplugee.cz/).

### ORLEN (ORLEN Charge; formerly Benzina)

- **Brand shown:** **ORLEN Charge** (own network, launched Apr 2026; first hub
  at Průhonice on the D1).
- **Company:** ORLEN Unipetrol RPA s.r.o. The Benzina fuel brand has been
  rebranded to ORLEN since 2019; only a few Benzina-branded stations remain.
- **Size:** MPO: 31 own chargers at 6 sites. ORLEN plans 11 own ultra-fast sites by end of
  2026 and 600+ HPC points by 2030. Today charging at 73 to 102 ORLEN
  stations is still run by partners (e.g. E.ON Drive); ORLEN plans to replace
  these with its own from 2027.
- Sources: [ORLEN Unipetrol press release, 13 Apr 2026](https://www.orlenunipetrol.cz/en/media/pressreleases/Pages/20260413-ORLEN_Charge_EN.aspx);
  [ORLEN, Aug 2023 rebranding](https://orlenunipetrol.cz/en/media/pressreleases/Pages/20230810-TZ-OrlenBenzina-Rebranding-EN.aspx).

### Smaller Czech Operators (good "Jiný" examples)

ELEKTRO-PROJEKCE (76 mostly AC posts), Chargee (33 stations), Statutární město
Ostrava (20), ŠKO-ENERGO (16), Veolia (11), MAXONE EV (10), car dealers,
hotels, municipalities. All small; free text covers them.

## Host brands that are not Operators in CZ

A user may remember the place, not the Operator. These host chargers but do
not run them in CZ:

| Host | Who actually runs the chargers |
|---|---|
| Kaufland | E.ON Drive (some ČEZ) |
| Tesco | ČEZ |
| OMV | PRE (PRO EMV joint company) |
| Billa | PRE |
| Penny | E.ON Drive |
| ORLEN partner stations | partners (e.g. E.ON Drive) until ORLEN Charge takes over |

Lidl is the exception: it runs its own chargers.

## Big European networks: do they operate in CZ?

| Network | Operates in CZ? | Size / note | Source |
|---|---|---|---|
| Tesla Supercharger | yes, 12 sites | ~85k stalls worldwide | MPO, Tesla North |
| IONITY | yes, 9 sites | 935 locations, 24 countries | ionity.eu |
| Shell Recharge | yes, 24 sites | also an eMSP abroad | MPO |
| MOL Plugee | yes, 29 sites | CEE (HU, SK, ...) | MPO |
| ORLEN Charge | yes, growing | PL, DE, CZ | ORLEN |
| Lidl | yes, 86 sites | Lidl charges in many EU countries | MPO |
| OMV | no own CPO in CZ (PRE runs it) | own network in AT, RO, ... | PRE press release |
| Kaufland | no own CPO in CZ (E.ON runs it) | own chargers in DE, PL | electrive |
| Allego | no | 32,000+ points, 15 countries (NL, DE, BE, FR, ...) | [allego.eu](https://www.allego.eu/) |
| Fastned | no | NL, DE, BE, UK, FR, CH, ... | [fastnedcharging.com](https://fastnedcharging.com/en) |
| GreenWay | no | Slovakia and Poland | E.ON Drive and ČEZ roaming lists |
| EnBW | no | Germany's largest HPC network | not in MPO |
| EVN | no | Austria (Lower Austria) | not in MPO |
| Powerdot, Eleport, Electra, Atlante | no | PL, Baltics, FR/BE, IT etc. | not in MPO |

For a Czech app, the European ones that matter are the ones a Czech driver
meets on the main holiday routes: **Ionity** and **Tesla** (both in CZ already),
then **GreenWay** (SK, PL), **OMV** and **EVN** (AT), **EnBW** and **Allego**
(DE). These are optional; "Jiný" covers them.

## Roaming-only brands (eMSPs): NOT Operators

These sell access to other companies' chargers. The charger belongs to the
Operator whose brand is on it, not to the app used to pay. They must not be in
the Operator list (if a user pays via one of them, the Operator is still e.g.
ČEZ).

- **Plugsurfing**: describes itself as a roaming platform, 1.25M+ points in
  26 countries; owns no chargers ([plugsurfing.com](https://www.plugsurfing.com/)).
- **Chargemap Pass**, **Electroverse** (Octopus Energy), **Bonnet**,
  **EnBW mobility+** (outside Germany), **Shell Recharge** card abroad.
- Car-maker cards: **Škoda Powerpass**, **Elli / VW We Charge**,
  **Mercedes me Charge**, **BMW Charging**, **Charge myHyundai**, **Kia Charge**.
- Fleet cards: **DKV**, **Eurowag**, **Shell Fleet**.
- Note: the Czech Operators' own apps (**futurego**, **PRE.Charge**,
  **E.ON Drive**) also work as eMSPs on other networks through roaming. Paying
  with futurego at a PRE charger is still a PRE Session.

## Recommended built-in list (ordered)

Ordered by Czech network size (MPO register, Aug 2026), then European
relevance. Display name is the brand a user recognises on the charger.

1. **ČEZ** (app futurego)
2. **PRE** (PRE POINT)
3. **E.ON** (E.ON Drive)
4. **innogy**
5. **Tesla Supercharger**
6. **Teplárny Brno**
7. **Lidl**
8. **Shell Recharge**
9. **Ionity**
10. **MOL Plugee**
11. **ORLEN Charge**
12. **Chargee** (optional; small)
13. **GreenWay** (optional; abroad: SK, PL)
14. **OMV** (optional; abroad: AT. In CZ, OMV sites are PRE)
15. **EnBW** (optional; abroad: DE)

Plus the free-text **Jiný** option. Items 1 to 11 cover about 86 % of the
public charging points in the MPO register.

Naming tips for the implementation:

- Show "ČEZ", "PRE", "E.ON". These are the names on the posts. Search
  aliases: futurego, PRE POINT / PREpoint / PRE.Charge, E.ON Drive.
- Keep innogy separate from E.ON (different owner in CZ).
- Do not add Kaufland, Tesco, Billa, Penny as Operators.
- Do not add Plugsurfing or any other eMSP.
