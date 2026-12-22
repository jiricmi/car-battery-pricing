# What an EVSE ID tells about the charger

Research for issue [#110](https://github.com/jiricmi/car-battery-pricing/issues/110), part of the map [#107](https://github.com/jiricmi/car-battery-pricing/issues/107) (prefill a Public Session from a Receipt). Researched on 2026-12-22.

**Question:** What can the app learn from an EVSE ID on a Receipt (`CZ*PRE*E1S8219*1`, `CZ*UFC*E30782*2`)? Who assigns the operator part in Czechia, which operator IDs belong to the built-in Operators, can Rated power or Place be looked up offline (ADR 0003), and how should OCR text be matched?

Each claim is marked **[verified]** with its source, or **[inferred]** when it is my reading or extrapolation.

## TL;DR

- **Only the first five characters mean anything to us.** An EVSE ID is `<country 2><operator 3>E<outlet ID>`. The country + operator prefix is issued by a national ID Registration Organisation (IDRO). The rest is chosen freely by the operator and is "not meant to contain other information" [verified: [IDACS][idacs], [eMI3][emi3]].
- **In Czechia the IDRO is ŘSD**, appointed by the Ministry of Transport, under AFIR Art. 20(1). It publishes the full list of Czech operator IDs at idro.rsd.cz, free, site licence CC BY-SA 4.0. It assigns only the first 5 characters, not whole EVSE IDs. IDs are never reassigned [verified: [CZ IDRO][idro-home], [terms][idro-terms], [list][idro-list]].
- **`CZ*UFC` is E.ON**: E.ON Drive Infrastructure CZ s.r.o. (IČO 14088924) in the IDRO register, and the `ID CPO` of all 305 of its stations in the MPO list. That includes two stations at Budějovická, Veselí nad Lužnicí [verified: [IDRO list][idro-list], [MPO XLSX][mpo-xlsx]]. Germany's E.ON Drive Infrastructure GmbH also holds `DE*UFC` [verified: [BDEW list][bdew]].
- **All 12 Czech built-in Operators map to known IDs.** Eleven are verified in both the IDRO register and the MPO list. E.ON has two IDs (`UFC`, `EON`). Chargee is only half-verified (`777`). Abroad: GreenWay `SK*GWP`/`SK*GWN`/`PL*GWP`/`PL*GWN`/`PL*7R5` and EnBW `DE*EBW` are verified. OMV Austria is not verified (`SK*O17` is OMV Slovakia). See §3.
- **Rated power and Place can't be derived from an EVSE ID with data we could bundle.** The MPO list has an `ID CPO` column but no EVSE IDs. Open Charge Map has 13 EVSE IDs on 5 of 646 CZ POIs. The Czech AFIR access point still has no charging source (content as of 2026-12-17). EAFO publishes only aggregates. Even operator + town doesn't determine the station's power for 73 % of MPO stations. **Receipts must show Rated power and Place themselves** [verified data, inferred conclusion: §4].
- **OCR matching:** look for `<country><sep?><known operator ID><sep?>E`, where the separator class covers `*`, `+`, `×`, `#`, `-`, `.` and whitespace, or no separator at all. Compare against a bundled list of operator IDs with OCR confusions folded (S/5, O/0, I/1, Z/2, B/8). The outlet part only needs to be skipped, never interpreted [inferred: §5].

## 1. EVSE ID structure

| Part | Rule | Source |
|---|---|---|
| Country code | 2 letters, ISO 3166-1 alpha-2, "SHALL represent the country where the EVSE is installed" | [verified: [eMI3 Part 2 §1.3.2.1][emi3]] |
| Separator `<S>` | `*1 ( "*" )`, i.e. an optional single `*` | [verified: [eMI3][emi3], [IDACS Annex 2][idacs]] |
| Operator ID | `3 (ALPHA / DIGIT)`, assigned by an issuing authority. eMI3 calls it "Spot Operator ID", IDACS "CPO or Location Owner ID" | [verified: [eMI3][emi3], [IDACS][idacs]] |
| ID type | `"E"` for an EVSE (charge point). IDACS adds `"S"` for a station and `"P"` for a pool; EVSE level is mandatory | [verified: [IDACS][idacs]] |
| Outlet / charge point ID | eMI3: 1–31 characters, alphanumerics plus optional `*` separators inside (example `FR*A23*E45B*78C`). IDACS: 1–30 alphanumerics (its ABNF has no inner `*`, but its own example `NL*XYZ*ECS1*A` has one). Chosen "freely" by the operator, unique within its domain over the EVSE's lifetime | [verified: [eMI3 §1.3.2.1–1.3.2.2][emi3], [IDACS Annex 2–3][idacs]] |
| Length | 7–37 characters without separators | [verified: [eMI3 §1.3.2.2][emi3]] |
| Case | "Alpha characters SHALL be interpreted case insensitively" | [verified: [eMI3][emi3], [IDACS][idacs]] |
| Check digit | none, unlike the contract (eMA) ID | [verified: [eMI3][emi3], [IDACS][idacs]] |
| Separator use | eMI3 recommends separators after the country and after the operator ID. IDACS "strongly advises" not to use separators between IT systems: they are "meant for visibility only", and where to put them is up to each company | [verified: [eMI3 p. 28][emi3], [IDACS §2][idacs]] |
| Meaning | IDs "are conceived by CSO/CPOs and MSPs purely as identifiers. Consequently, they are not meant to contain other information" | [verified: [IDACS §1][idacs]] |

**Lineage.** The format comes from ISO 15118-2:2014, and eMI3 "specified and clarified some characters" of it. IDACS (the EU CEF project behind today's national IDROs) adopted it [verified: [IDACS §2][idacs]]. I did not read ISO 15118-2 or DIN SPEC 91286 (both paywalled). The eMI3 v1.0 text (22/04/2015) is the public reference [verified: [eMI3][emi3]].

**What the samples say** [inferred, from the grammar above]:

- `CZ*PRE*E1S8219*1`: CZ, operator `PRE`, EVSE, outlet `1S8219*1`.
- `CZ*UFC*E30782*2`: CZ, operator `UFC`, EVSE, outlet `30782*2`.

The trailing `*1`/`*2` looks like a point number within a station, like the IDACS example `NL*XYZ*ECS1*A` / `…*B` [verified: [IDACS Annex 3][idacs]]. But the outlet part is operator-specific, so that reading is not guaranteed. Other Czech operators use other schemes: OCM has `CZ*PRE*E2S0005*1`, `CZ*UFC*E25035969*1`, `CZ*TBR*E105933582*2`, `CZ*EON*E22117363*1` and `CZ*LDL*E00000022` [verified: [OCM export][ocm-export], CZ folder, `Connections[].Reference`].

## 2. Who issues operator IDs in Czechia

- **The CZ IDRO is Ředitelství silnic a dálnic s. p. (ŘSD).** "Ministerstvo dopravy pověřilo výkonem funkce IDRO Ředitelství silnic a dálnic s. p. (ŘSD)", partly because ŘSD took part in the EU project IDACS. The legal basis is "čl. 20 odst. 1 nařízení … (EU) 2023/1804" (AFIR) [verified: [CZ IDRO home][idro-home]]. Not MPO, not ERÚ, not an association, not Hubject.
- **What it assigns:** "CZ IDRO přiděluje prvních 5 znaků ID kódu … CZ IDRO však nepřiděluje EVSE ID" [verified: [terms][idro-terms]]. So nobody publishes whole Czech EVSE IDs centrally.
- **Rules relevant to bundling** [verified: [terms][idro-terms], [FAQ][idro-faq]]:
  - Every CPO operating in Czechia must have a valid Czech ID.
  - A company that is both CPO and MSP gets two IDs (Operator ID and Provider ID), which may be the same string. The same string can't belong to different companies.
  - IDs are valid once published on the ŘSD website, with no time limit. They can't be transferred, and "ID kód, který byl v minulosti přidělen a užíván … nelze znovu přidělit". So a published ID never changes meaning, which makes a bundled list safe to keep.
  - Requests are processed within 10 working days. The service is free. Terms dated 20. 05. 2025.
- **Public list:** [idro.rsd.cz/seznam_registraci][idro-list], "seznam všech platně registrovaných ID kódů vydaných v České republice". It's an HTML table: country, ID CPO, ID MSP, IČO, company name, website. 96 rows on 2026-12-22, 85 CPO IDs and 27 MSP IDs per the home page [verified]. There is no API or file download. The site footer licenses the site under **CC BY-SA 4.0** [verified: [CZ IDRO home][idro-home]]. Operator codes and company names are bare facts anyway [inferred].
- **The MPO list also has an `ID CPO` column** ("identifikátor provozovatele dobíjecí stanice"), self-reported by operators, updated about monthly [verified: [MPO XLSX][mpo-xlsx] header; frequency per [open-charger-data research][ocd]]. It mostly agrees with the IDRO list. The disagreements (MPO as of 31. 10. 2026 vs IDRO on 2026-12-22) [verified, by comparing both]:
  - `EON`: MPO has it for E.ON Česká republika s.r.o. (125 stations) and E.ON Energie, a.s. (50). IDRO lists `EON` only as an **MSP** ID of E.ON Energie.
  - `777`: MPO has it for Chargee infrastructure s.r.o. (21) and Chargee eMobility a.s. (10). IDRO lists `777` and `GEE` only as **MSP** IDs of Chargee eMobility.
  - `ENC`: MPO has it for MAXONE EV, s.r.o. IDRO has it for ENIC s.r.o.
  - MPO codes missing from IDRO entirely: `APP`, `EVM`, `GOP`, `RAT`, `ZAS`, `ZD1`.
  - 23 IDRO CPO IDs don't appear in the MPO list, e.g. `GWP` (GreenWay CZ), `ELC` (Electra), `HMP` (Technologie hl. m. Prahy), `MBX`.
- **Elsewhere:** the EU Alternative Fuels Observatory runs an ID Registration Repository (IDRR) page with a directory of national IDROs and links to public registers: AT ladestellen.at, Benelux, DE BDEW, PL EIPA, SK MH SR, … Its CZ entry was "Information will be published soon" [verified: [EAFO IDRR][eafo-idrr], as fetched 2026-12-22].

## 3. Operator IDs of the built-in Operators (`src/core/operators.ts`)

"Both" means the ID is in the CZ IDRO register as a CPO ID and in the MPO list's `ID CPO` column for that company.

| Built-in Operator | Operator ID(s) | Holder | Status |
|---|---|---|---|
| ČEZ | `CZ*CEZ` | ČEZ, a. s. (MPO: 1,061 stations) | verified, both [idro-list][idro-list], [mpo-xlsx][mpo-xlsx] |
| PRE | `CZ*PRE` | Pražská energetika, a.s. (911) | verified, both |
| E.ON | `CZ*UFC` | E.ON Drive Infrastructure CZ s.r.o. (305) | verified, both. Also `DE*UFC` = E.ON Drive Infrastructure GmbH [verified: [BDEW][bdew]] |
| E.ON | `CZ*EON` | E.ON Česká republika s.r.o. (125) + E.ON Energie, a.s. (50) | MPO `ID CPO` [verified]. IDRO has `EON` only as an MSP ID of E.ON Energie [verified]. That it appears in EVSE IDs is supported by OCM `CZ*EON*E22117363*1` [verified: [OCM][ocm-export]] |
| innogy | `CZ*INN` | innogy Energo, s.r.o. (232) | verified, both |
| Tesla | `CZ*TSL` | Tesla Czech Republic, s.r.o. (120) | verified, both. Also `PL*TSL` [verified: [EIPA][eipa]] |
| Teplárny Brno | `CZ*TBR` | Teplárny Brno, a.s. (123) | verified, both |
| Lidl | `CZ*LDL` | Lidl Česká republika s.r.o. (86) | verified, both |
| Shell | `CZ*TNM` | Shell Czech Republic a.s. (49) | verified, both. Also `SK*TNM`, `DE*TNM`, and `NL*TNM` used by Shell Polska [verified: [SK list][sk-idro], [BDEW][bdew], [EIPA][eipa]]. That `TNM` stands for The New Motion (Shell Recharge's predecessor) is [inferred] |
| Ionity | `CZ*IOY` | IONITY GmbH, odštěpný závod (40) | verified, both. Also `SK*IOY`, `PL*IOY`, `DE*IOY` (and `DE*ION`) [verified] |
| MOL | `CZ*MOL` | MOL Česká republika, s.r.o. (33) | verified, both |
| ORLEN | `CZ*ORL` | ORLEN Unipetrol RPA s.r.o. (31) | verified, both |
| Chargee | `CZ*777` | Chargee infrastructure / eMobility (31) | MPO `ID CPO` [verified]. IDRO has `777` and `GEE` only as MSP IDs [verified]. Which one appears in real Chargee EVSE IDs: unknown, needs a Receipt |
| GreenWay (SK, PL) | `SK*GWP`, `SK*GWN`; `PL*GWP`, `PL*GWN`, `PL*7R5`; `CZ*GWP` | GreenWay Slovensko s. r. o.; GreenWay Polska Sp. z o.o.; GreenWay CZ a.s. | verified [SK list as of 31.8.2026][sk-idro], [EIPA][eipa], [IDRO][idro-list] |
| OMV (AT) | not found | OMV Austria | **not verified**: ladestellen.at is a JavaScript app and I didn't reach its ID register. `SK*O17` is OMV Slovensko's CPO ID [verified: [SK list][sk-idro]] |
| EnBW (DE) | `DE*EBW` | EnBW mobility+ AG & Co. KG | verified [BDEW][bdew]. (`DE*ODR` is EnBW Ostwürttemberg DonauRies, a regional subsidiary) |

Observations:

- One brand can hold several IDs (E.ON: `UFC` + `EON`; GreenWay: `GWP` + `GWN`). Several brands reuse the same 3 characters across countries (`TNM`, `IOY`, `GWP`, `UFC`, `TSL`), but the IDs are issued per country. So the lookup key is country + operator, and a mapping from operator ID to built-in Operator is a short hand-made table [verified data, inferred design].
- The EVSE ID names the **CPO** (the Operator), never the app or MSP the user paid through. That fits the glossary's Operator ("the brand on the charger") and the map's rule that FordPass is never the Operator [inferred].
- The receipt "E.ON Kaufland Veselí nad Lužnicí" with `CZ*UFC*…` IDs fits the MPO list. UFC has two stations at "Budějovická, 391 81 Veselí nad Lužnicí": 001 has 2 × 150 kW CCS2 (UFC) and 002 has 2 × 50 kW CCS2 (DC), both commissioned on the same day [verified: [MPO XLSX][mpo-xlsx]]. That the Kaufland is on Budějovická is [inferred].

## 4. Can Rated power or Place be derived from an EVSE ID?

**No, not from data we could bundle today.** The ID itself carries no power or location (§1). A lookup would need a table from EVSE ID to station, and none exists for Czechia:

| Source | Has EVSE IDs? | Power per point? | Licence / update | Verdict |
|---|---|---|---|---|
| **MPO list** (XLSX, 3,805 stations) | **No.** Only `ID CPO` (operator) per station [verified: header of the [31. 10. 2026 file][mpo-xlsx]] | Yes, nominal kW for up to 3 connectors [verified] | About monthly. Licence unclear: site footer says CC BY-NC-ND 3.0 CZ [verified in [open-charger-data][ocd]] | Can't join on EVSE ID |
| **Open Charge Map** CZ export (646 POIs) | Practically no: 13 connection `Reference` values on 5 POIs (`CZ*UFC`, `CZ*PRE`, `CZ*TBR`, `CZ*EON`, `CZ*LDL`) [verified: [ocm-export][ocm-export], commit of 2026-04-22] | Yes (`PowerKW`) | CC BY 4.0. Irregular updates, mostly stale [verified in [open-charger-data][ocd]] | Too sparse |
| **Czech NAP** (AFIR access point) | No charging source registered. AFIR Art. 20 is listed as in scope [verified: [registr.dopravniinfo.cz][cz-nap], content as of 2026-12-17] | n/a | n/a | Nothing yet |
| **EAFO** | No. The downloads are aggregated statistics (recharging points per country / AFIR power level). Its source is Eco-Movement, "which collects the recharging point POI data directly from CPOs" [verified: [EAFO FAQ][eafo-faq]]. That no point-level data is published is [inferred] from the FAQ listing only aggregate downloads | aggregated only | Monthly. Licence not stated on the FAQ | Not usable |
| **AFIR static data** (future, per CPO via NAP) | Yes: AFIR static data includes ID codes, and max power per station and recharging point [verified in [open-charger-data][ocd], citing AFIR Art. 20 / IR 2025/655] | Yes | "Free and unrestricted" access by law. Redistribution terms per source | Possible future **build-time** source once Czech CPOs register feeds. Revisit then |

**Fallback: operator + town from the Receipt → MPO station.** I measured on the MPO file how often the operator (`ID CPO`) plus the town (`obec`) identifies the power [verified, my computation on the [31. 10. 2026 file][mpo-xlsx]]:

- Only **16.6 %** of stations are the sole station of their operator in their town.
- Only **26.8 %** get a single connector power.
- By operator: ČEZ 9.7 %, PRE 5.3 %, UFC 18.0 %, EON 16.0 %, innogy 80.2 %.
- Veselí shows why: UFC has a 150 kW and a 50 kW station at the same address.

So even with MPO permission, a bundled station list would only *suggest* Rated power, and the user would still have to choose [inferred].

**Conclusion** [inferred]: the EVSE ID gives the **Operator** reliably, offline, from a ~15-entry table. **Rated power** and **Place** have to come from the Receipt's own text ("Typ 2 · AC · 22 kW", the station name) or from the user. That fits the map's "whatever isn't found is reported as not found".

## 5. OCR robustness

The known misread: `E1S8219` came out as `E158219+2` on a real invoice. That's `S`→`5`, and `*`→`+` [verified, from the issue].

What to expect [inferred, from the format and common OCR confusions; not measured on ML Kit]:

- **Separators.** `*` is small and set high on the line, so OCR may return `+`, `×`, `x`, `#`, `-`, `.`, `'` or a space, or drop it. Receipts may also print IDs without separators at all, which is legal (§1).
- **Character confusions in alphanumerics:** `S`↔`5`, `O`↔`0`, `I`/`l`↔`1`, `Z`↔`2`, `B`↔`8`, `G`↔`6`. The country code is letters only, so `C2` can safely be read as `CZ`. The operator ID may legitimately contain digits (`777`, `100`, `TU1`), so it can't be "fixed" without a known list.
- **Line breaks** can split a long ID, and app screenshots may truncate it with `…`.

Recommended matching [inferred]:

1. **Normalise** the OCR text: NFKC, uppercase. Treat `[*+×✱∗#·\-.'\s]` between ID parts as a separator, and also accept no separator.
2. **Anchor on country + known operator + `E`**:
   ```
   \b(?<cc>C[Z2]|SK|5K|PL|AT|DE)[SEP]?(?<op>[A-Z0-9]{3})[SEP]?E[A-Z0-9]
   ```
   where `[SEP]` is the separator class from step 1. Accept a match only if `op` matches a bundled operator ID for that country, comparing both strings with confusions folded (e.g. map `O→0, I→1, L→1, S→5, Z→2, B→8` on both sides). Requiring a known operator ID keeps false positives in ordinary text near zero, even without separators.
3. **Don't parse the outlet part.** Nothing bundled can use it (§4), so its misreads (`1S8219`→`158219+2`) don't matter. Skip it.
4. **No EVSE ID found** → fall back to a built-in Operator name in the station name ("E.ON Drive Veselí…"), as the map already says.
5. **Test fixtures**: anonymised OCR text with each separator variant, a missing separator, `S/5` and `O/0` swaps in the outlet part, and `C2`/`CZ`.

The bundled table would be about 15 country + operator pairs (§3), each mapped to a built-in Operator name. Unknown CZ operator IDs could optionally fall back to the IDRO company name. That list is CC BY-SA 4.0 and would need attribution; a hand-made table of 15 facts arguably doesn't [inferred].

## Sources

- [idro-home]: CZ ID Registration Office (ŘSD), home page, https://idro.rsd.cz/ (fetched 2026-12-22)
- [idro-list]: CZ IDRO, "Seznam registrací", https://idro.rsd.cz/seznam_registraci (96 rows, fetched 2026-12-22)
- [idro-terms]: CZ IDRO, "Podmínky vydávání ID kódů" (Aktualizace 20. 05. 2025), https://idro.rsd.cz/podminky-pouziti
- [idro-faq]: CZ IDRO, FAQ, https://idro.rsd.cz/faq
- [emi3]: eMI3, "V1.0 Electric Vehicle ICT Interface Specifications, Part 2: Business Objects", 22/04/2015, §1.3.2, copy at https://wiki.openstreetmap.org/w/images/9/9a/EMI3-standard-v1.0-Part-2.pdf (original: emi3group.com, archived at http://web.archive.org/web/20230327135510/https://emi3group.com/wp-content/uploads/sites/5/2018/12/eMI3-standard-v1.0-Part-2.pdf)
- [idacs]: IDACS (Netherlands Enterprise Agency et al.), "E-mobility ID-codes – the purpose of IDs, ID usage and ID format", V2.0, 30-06-2022, https://english.rvo.nl/sites/default/files/2023-07/20220630_IDACS_Activity_1WhitepaperIDFormat_and_syntax.pdf
- [eafo-idrr]: European Alternative Fuels Observatory, Identification Registration Repository (IDRR), https://alternative-fuels-observatory.ec.europa.eu/node/1535
- [eafo-faq]: EAFO, Frequently asked questions, https://alternative-fuels-observatory.ec.europa.eu/general-information/frequently-asked-questions
- [mpo-xlsx]: MPO, "Seznam veřejně přístupných dobíjecích stanic", stav k 31. 10. 2026, https://mpo.gov.cz/assets/cz/energetika/statistika/statistika-a-evidence-cerpacich-a-dobijecich-stanic/2026/11/Seznam_verDS_2026_10_31_v00.xlsx (downloaded and analysed 2026-12-22)
- [ocd]: Research "Open data and APIs on public chargers", branch `research/open-charger-data`, `docs/research/open-charger-data.md` (issue #70)
- [ocm-export]: Open Charge Map data export, https://github.com/openchargemap/ocm-export (folder `data/CZ`, last commit 2026-04-22, analysed 2026-12-22)
- [cz-nap]: Národní registr dopravních informací (Czech NAP), https://registr.dopravniinfo.cz/cs/ (verze 0.18.0, obsah k 2026-12-17)
- [bdew]: BDEW Codenummern, EVSE Operator-ID Liste, https://bdew-codes.de/Codenumbers/EMobilityId/OperatorIdList (Excel `DownloadActiveEVSECodes`, downloaded 2026-12-22)
- [sk-idro]: Ministerstvo hospodárstva SR, IDRO, "Zoznam registrácií k 31.8.2026", https://www.economy.gov.sk/priemysel/idro-new/zoznam-registracii
- [eipa]: UDT EIPA, list of registered IDs (Poland), https://eipa.udt.gov.pl/list

[idro-home]: https://idro.rsd.cz/
[idro-list]: https://idro.rsd.cz/seznam_registraci
[idro-terms]: https://idro.rsd.cz/podminky-pouziti
[idro-faq]: https://idro.rsd.cz/faq
[emi3]: https://wiki.openstreetmap.org/w/images/9/9a/EMI3-standard-v1.0-Part-2.pdf
[idacs]: https://english.rvo.nl/sites/default/files/2023-07/20220630_IDACS_Activity_1WhitepaperIDFormat_and_syntax.pdf
[eafo-idrr]: https://alternative-fuels-observatory.ec.europa.eu/node/1535
[eafo-faq]: https://alternative-fuels-observatory.ec.europa.eu/general-information/frequently-asked-questions
[mpo-xlsx]: https://mpo.gov.cz/assets/cz/energetika/statistika/statistika-a-evidence-cerpacich-a-dobijecich-stanic/2026/11/Seznam_verDS_2026_10_31_v00.xlsx
[ocd]: https://github.com/jiricmi/car-battery-pricing/blob/research/open-charger-data/docs/research/open-charger-data.md
[ocm-export]: https://github.com/openchargemap/ocm-export
[cz-nap]: https://registr.dopravniinfo.cz/cs/
[bdew]: https://bdew-codes.de/Codenumbers/EMobilityId/OperatorIdList
[sk-idro]: https://www.economy.gov.sk/priemysel/idro-new/zoznam-registracii
[eipa]: https://eipa.udt.gov.pl/list
