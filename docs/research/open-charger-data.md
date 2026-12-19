# Open data and APIs on public chargers (CZ / EU)

Research for issue [#70](https://github.com/jiricmi/car-battery-pricing/issues/70), part of the map issue [#68](https://github.com/jiricmi/car-battery-pricing/issues/68). Researched on 2026-12-19.

**Question:** Could open charger data supply the optional **Operator** and **Rated power** of a Public Session, and maybe the place where the car was charged? Either bundled into the APK at build time (offline, as [ADR 0003](../adr/0003-no-network-access-apk-requests-no-permissions.md) requires) or queried live (which would mean revisiting ADR 0003).

## TL;DR

- **The best source for Czechia is the MPO list of public charging stations.** It's an official XLSX, updated about monthly, with no API key. It has about 3,800 stations, the Operator, coordinates, address, and the rated power of each connector. The licence is the weak point: the file has no licence of its own, and the MPO website footer says CC BY-NC-ND 3.0 CZ. Ask MPO for written permission before we bundle data derived from it.
- **Open Charge Map** is CC BY 4.0 (all CZ entries) and safe to redistribute with attribution, but its CZ coverage is thin and stale: 646 POIs in the official export against 3,800 MPO stations. The live API needs a free key.
- **The Czech AFIR National Access Point has no charging data yet.** The Czech NAP (registr.dopravniinfo.cz) lists AFIR Art. 20 as in scope but has no registered source (content as of 2026-12-14). When sources appear, they will be per-operator DATEX II APIs: free and unrestricted by law, but live-only and meant for machine consumers.
- **OCPI** is a B2B roaming protocol: you need bilateral credentials, and there is no public endpoint. Not usable by this app.
- **WattBox** says it syncs the official MPO register monthly, and it checks operators' price lists itself.
- **Feasibility:** (a) a bundled **Operator list** is cheap and low-risk: about 6 KB, or a hand-curated brand list. (b) A bundled **station list** is feasible in size, about 60 KB gzipped, but depends on MPO permission (or on OCM's thin data). (c) **Live queries** would add little that build-time data doesn't, and they break the no-permissions guarantee. Not recommended.

## 1. MPO: list of publicly accessible charging stations (Czech registry)

| Aspect | Finding |
|---|---|
| Publisher | Ministry of Industry and Trade (MPO), "Oddělení analýz a datové podpory koncepcí". The list comes from the register kept under § 6 of Act No. 311/2006 Sb., on fuels ([MPO page][mpo-page]). |
| Format | One XLSX file, about 621 kB, sheet `List1` ([MPO page][mpo-page]). Not in the national open-data catalogue (none found). No API. |
| Cost / key / rate limit | Free download, no key, no rate limit (a static file). |
| Freshness | The current file is "stav k 31. 10. 2026", published 20.11.2026. The previous one was as of 31. 8. 2026, published 18.9.2026 ([kurzy.cz mirror][kurzy]). The page says "Seznam je průběžně aktualizován", so in practice it's roughly monthly, about three weeks after the cut-off date. Data is published "ve stavu, jak byly údaje oprávněnými osobami nahlášeny", i.e. as the operators reported it, unchecked ([MPO page][mpo-page]). Owners must report a station before it enters operation ([portal.gov.cz S1232][portal]). The service page doesn't mention any duty to report later changes. |
| CZ coverage | 3,800 stations, 6,619 charging points, 2,853 of them above 22 kW ([MPO page][mpo-page]). This is the official count, so it's the most complete source. The XLSX has 3,805 station rows with coordinates: one section for cars and light vans, and one for heavy vehicles. |
| Fields per station (verified in the 2026-10-31 file) | Address: `ulice`, `pozice` (order at the same address), `PSČ`, `obec`; `provozní doba`; GPS `LAT`, `LON` (WGS84 decimal); `ID CPO` (short operator code, e.g. `PRE`, `EON`; empty in 318 rows, 71 distinct values); **`Provozovatel`** (operator legal name); total station power (kW); number of charging points; **for up to 3 connectors**: charging type (AC/DC/UFC), **nominal max. power of the connector (kW)**, connector standard (Typ 2, CCS2, CHAdeMO), socket/cable, excluded concurrency; commissioning date (Excel serial); accessibility for disabled people. |
| Operator values | 229 distinct `Provozovatel` names. Top: ČEZ, a. s. (1,061), Pražská energetika, a.s. (913), E.ON Drive Infrastructure CZ s.r.o. (305), innogy Energo, s.r.o. (232), E.ON Česká republika s.r.o. (125), Teplárny Brno (123), Tesla Czech Republic (120), Lidl (86), … These are **legal entities, not brands**: E.ON appears under three company names, and Shell Recharge or IONITY appear as legal names. The values aren't normalised either (`Typ 2` vs `TYP 2`, `CHAdeMO` vs `chademo`). |
| Dump size | XLSX 621 kB. A compact JSON of [street, town, lat, lon, operator, station kW] for all rows is 311 kB raw / **60 kB gzipped**. The list of distinct operator names is about 6 kB. (Measured here.) |
| Licence | **Unclear.** The XLSX and the page give no data licence. The MPO website footer links "Licenční ujednání" to **CC BY-NC-ND 3.0 CZ** ([MPO page][mpo-page], footer). Applied literally, ND (no derivatives) would forbid a reshaped, filtered extract, and NC forbids commercial use. Whether the footer covers a statutory register at all, or whether the facts are free to reuse (copyright doesn't protect bare facts; Czech law has a database right), is a legal question this research doesn't settle. **Recommendation:** email the contact named on the page (MPO, Oddělení analýz a datové podpory koncepcí) and ask for permission to bundle an extract with attribution, or for an open licence. |
| Attribution (if allowed) | "Zdroj: MPO, Seznam veřejně přístupných dobíjecích stanic, stav k DD. MM. RRRR" would fit the footer's BY term. |

## 2. Open Charge Map (OCM)

| Aspect | Finding |
|---|---|
| What | Non-profit, community-run global registry ([OCM terms][ocm-terms]). |
| API | REST `https://api.openchargemap.io/v3/poi` with `countrycode`, `latitude`/`longitude`/`distance`, `operatorid`, `maxresults`, `compact`, output `json`/`geojson`/`xml`/`csv` ([OCM OpenAPI spec][ocm-spec]). |
| API key | **Required.** A request without a key returns HTTP 403 "You must specify an API key using the key query parameter or x-api-key header" (tested 2026-12-19). The key is free after you register an application at openchargemap.org/profile/applications ([spec][ocm-spec]). Note: a key embedded in an APK is public. |
| Rate limits | No numeric limit. "Fair Usage Policy": no SLA; "Do not repeatedly call the API with duplicate queries. Debounce/throttle"; OCM may ban callers "if callers make excessive/indescriminate use"; for high volume, "host your own API mirror". To refresh the whole dataset "please clone our data from GitHub" ([spec][ocm-spec]). |
| Bulk dump | [`openchargemap/ocm-export`][ocm-export]: one JSON file per POI under `data/<ISO country>/`, plus `referencedata.json` (operators, connection types, data providers with licence text). The README calls it "experimental". The last update commit is 2026-04-22, before that 2025-09-04, so it's refreshed irregularly. |
| Licence | Data entered by OCM contributors (DataProvider 1): **CC BY 4.0** ([OCM terms][ocm-terms]; `referencedata.json`). Imported data stays the original provider's copyright, with varying licences, some even NC-SA. Apps must show "the appropriate Data Provider attribution (including license terms)" to end users ([OCM terms][ocm-terms]). The API can filter to open-licensed data with `opendata=true` ([spec][ocm-spec]). **All 646 CZ POIs in the export are DataProvider 1, i.e. CC BY 4.0**, so they can be redistributed inside an APK if the app shows attribution ("© Open Charge Map contributors, CC BY 4.0"). |
| Fields per POI | `OperatorID` → `Operators[].Title` in reference data; `AddressInfo` (Title, AddressLine1, Town, Postcode, **Latitude, Longitude**); `Connections[]` with `ConnectionTypeID`, `Amps`, `Voltage`, **`PowerKW`**, `CurrentTypeID`, `Quantity`; `DateLastVerified`, `DateLastStatusUpdate`, `StatusTypeID`, `UsageTypeID` (verified on the CZ export). |
| CZ coverage | **646 POIs** in the export (vs 3,800 MPO stations). By operator: ČEZ 143 (MPO: 1,061), "Business Owner at Location" 109, Tesla 85, "Unknown Operator" 79, PRE 56 (MPO: 913), E.ON (CZ) 52, Evmapa 39, OlifeEnergy 27, … `PowerKW` is filled on 1,155 of 1,271 connections. |
| CZ freshness | By `DateLastStatusUpdate`: 2015–2021 = 487 POIs (75 %), 2022–2023 = 18, 2024 = 25, 2025 = 77, 2026 = 39. Mostly stale. |
| Dump size | CZ folder: 646 files, 1.46 MB (compact, with comments). Stripped to the fields we need, it's tens of kB. `referencedata.json` is 564 kB (worldwide). |

## 3. EU National Access Points under AFIR (and the Czech NAP)

**What AFIR requires** ([Regulation (EU) 2023/1804, Art. 20][afir]):

- By 14 April 2025, operators of public charging points must make static and dynamic data available "at no cost" (Art. 20(2)).
  - **Static data:** geographic location, number of connectors, parking for disabled people, contact information of owner and operator, opening hours. For recharging points also: ID codes (at least the CPO's), connector type, AC/DC, max power of the station and of the recharging point (kW), vehicle type compatibility.
  - **Dynamic data:** operational status, availability, ad hoc price, 100 % renewable yes/no. Dynamic data isn't required for free-of-charge points.
- Each operator must run an API "that provides free and unrestricted access" to this data and register it with the NAP (Art. 20(3)).
- Member States must make the data accessible "on an open and non-discriminatory basis to all data users through their national access points" by 31 Dec 2024 (Art. 20(4)).
- The Commission must set up a **common European access point** by 31 Dec 2026 (Art. 20(5)). No launch announcement found as of 2026-12-19.

**Format and frequency** ([Implementing Regulation (EU) 2025/655][ir655]):

- From 14 April 2026, data must follow the DATEX II alternative-fuels data model, at least CEN/TS 16157-10:2022 (Art. 1).
- Static data must be updated within 24 hours of a change, dynamic data within one minute (Art. 2).
- OCPI isn't the mandated format. Some NAPs accept OCPI and convert it (e.g. the Netherlands, Finland), but that's national practice.

**Licence:** AFIR says "free and unrestricted access". The underlying NAP Regulation for traffic data ([Delegated Regulation (EU) 2022/670][rtti], recital 6) notes that data from private holders "may be subject to licence agreements to regulate their re-use". So each source's terms need checking. No common licence exists.

**Czech NAP:** The [Národní registr dopravních informací][cz-nap] (registr.dopravniinfo.cz, run for ŘSD/NDIC) "plní funkci národního přístupového bodu (NAP) České republiky". It's a metadata catalogue that points to providers' sources. Its legal-framework section lists "2023/1804, čl. 20 — dobíjecí a čerpací stanice" as in scope. **But no AFIR / charging-station source is registered**: content version 2026-12-14 lists only NDIC traffic DATEX II feeds, ČÚZK INSPIRE, MD ČR NeTEx/OneTicket, CEDA TPEG and TomTom. So there's no Czech NAP charger feed to evaluate yet: no fields, size or key requirements.

**For this app:** NAP data is per-operator, live, machine-to-machine DATEX II (XML/JSON over HTTPS), built for navigation and roaming providers. Once it exists, it could in principle feed a **build-time** script, if the terms allow redistribution. On the phone it would need network access.

## 4. OCPI (Open Charge Point Interface)

- Developed by the EVRoaming Foundation. The current release is **2.3.0** (core published on branch `2.3.0/release/core`, 2026-11), and OCPI 3 is in development, open to Foundation contributors only ([ocpi/ocpi README][ocpi-readme]).
- The spec document is licensed **CC BY-ND 4.0** ([copyright.asciidoc][ocpi-copyright]). That licence covers the document, not any charger data.
- It's a **B2B roaming protocol** between CPOs, eMSPs and hubs. Every request carries `Authorization: Token <credentials token>`, and tokens are exchanged bilaterally through the Credentials module ([transport_and_format][ocpi-transport]). **There is no anonymous public endpoint.** A consumer app would need a roaming agreement with each CPO or hub.
- The Locations module has what we need: `operator` (BusinessDetails), `address`, `coordinates`, and per connector `max_electric_power` (W). It also has a `publish` flag: the owner can forbid publishing a location in apps ([mod_locations][ocpi-locations]).
- **Verdict:** not a data source for us, only a data model other sources (OCM, NAPs) may be fed from.

## 5. WattBox (Czech app)

- WattBox is an independent Czech EV website and app, not an operator ([wattbox.cz][wattbox]).
- Its own article says the map "pokrývá přes 2 400 stanic v České republice z oficiálního registru Ministerstva průmyslu a obchodu", and "WattBox synchronizuje oficiální registr MPO měsíčně a ceníky operátorů průběžně ověřuje proti oficiálním zdrojům" ([wattbox.cz blog][wattbox-blog]).
- Its about page says community contributions (photos, check-ins, price confirmations) come "přímo z mapy". Prices are published "jen ověřené". "Část stanic na mapě ukazuje obsazenost v reálném čase", with no source named for the live occupancy ([o projektu][wattbox-about]).
- **So: MPO register (monthly) + their own price-list curation + community input.** No licence or attribution for the MPO data is shown on these pages.

## 6. Comparison

| | MPO list | OCM | Czech NAP (AFIR) | OCPI |
|---|---|---|---|---|
| Free | yes | yes | yes (by law) | n/a (B2B) |
| Key | no | yes (free) | not yet known | bilateral token |
| Rate limit | none (file) | fair use, may ban | unknown | per contract |
| Licence for APK bundling | unclear: footer CC BY-NC-ND 3.0 CZ → **ask MPO** | CC BY 4.0 (CZ) → OK with attribution | per source, unknown | n/a |
| Operator | legal name (229), short CPO code | operator ID → name | CPO ID + contact | `operator`, `party_id` |
| Rated power per connector | yes (kW, up to 3 connectors) | yes (`PowerKW`) | yes (point and station kW) | yes (`max_electric_power`, W) |
| Address + coordinates | yes | yes | yes | yes |
| CZ coverage | ~3,800 stations (official) | 646 POIs, mostly ≤ 2021 | none published yet | n/a |
| Freshness | ~monthly snapshot | irregular | ≤ 24 h static / ≤ 1 min dynamic (when it exists) | real time |
| CZ dump size | 621 kB XLSX → ~60 kB gz compact | 1.46 MB → tens of kB compact | n/a | n/a |

## 7. Feasibility for this app

### (a) Build-time bundled Operator list (suggestions for the Operator field)

**Feasible and cheap.** ADR 0003 stays as it is.

- From MPO: 229 legal names, about 6 KB. They're legal entities, so a small hand-made mapping to brands people recognise from receipts would be needed (ČEZ, PRE, E.ON, innogy/E.ON, Tesla, IONITY, Shell Recharge, Lidl, MOL, Orlen, …). Copying a list of company names is the least risky use of MPO data, but the licence question above still applies to a direct extract.
- From OCM: about 20 CZ operator names, CC BY 4.0, but incomplete.
- **Simplest option:** a short hand-curated list of the ~15–20 big CZ brands, with MPO used only to *check* it. No data is redistributed, nothing needs attribution, and it stays a free-text field with suggestions.

### (b) Build-time bundled station list (pick the place, prefill Operator and Rated power)

**Feasible technically, blocked on licensing for the good source.**

- Size isn't a problem: about 60 kB gzipped for all ~3,800 CZ stations with street, town, coordinates, operator and kW.
- Freshness: a build-time snapshot ages between releases. MPO itself is a monthly snapshot of self-reported data, so a release every few months loses little. New stations would be missing, so the user must always be able to type the place manually.
- Picking without GPS: the app has no location permission, and ADR 0003 forbids all permissions. So "nearby" doesn't work. Picking would mean searching by town or street, or a map, which issue #68 covers. Offline map tiles would be a separate, much bigger question.
- **MPO:** best coverage, but get written permission (or an open licence) from MPO first, and show the source and date in the app.
- **OCM:** legally clean (CC BY 4.0 with an attribution screen), but 646 mostly stale POIs. Too thin to rely on for CZ.
- Prefilling Rated power from a station is approximate: a station has several connectors with different power, so the user would still choose the connector.

### (c) Live queries

**Possible, but not worth it.**

- They need the `INTERNET` permission, which reverses ADR 0003. They would also need a CSP change (`connect-src`) and a new threat model: query locations leak to a third party.
- **OCM live:** a key embedded in the APK (public), fair-use throttling, and the same thin CZ data as the dump.
- **MPO:** no API, so live adds nothing over a bundled snapshot.
- **Czech NAP / AFIR:** no Czech source registered yet. When sources appear, they're per-operator DATEX II feeds meant for aggregators, not for a phone app querying a dozen CPO APIs. Their only real gain is dynamic data (availability, ad hoc price), which this app doesn't need. It logs past Sessions from a receipt.
- If we ever wanted fresher data without giving the app network access, the way to get it is a **more frequent build-time refresh** (a CI job that regenerates the bundled JSON from the MPO XLSX), not runtime network access.

**Recommendation:** start with (a) as a curated brand list. Ask MPO about licensing. If they allow it, add (b) from the MPO XLSX, generated by a build script and searchable by town or street. Keep ADR 0003 unchanged.

## Sources

- [mpo-page]: MPO, "Seznam veřejně přístupných dobíjecích stanic" (stav k 31. 10. 2026, published 20.11.2026), https://mpo.gov.cz/cz/energetika/statistika/statistika-a-evidence-cerpacich-a-dobijecich-stanic/seznam-verejne-pristupnych-dobijecich-stanic--280706/. XLSX: https://mpo.gov.cz/assets/cz/energetika/statistika/statistika-a-evidence-cerpacich-a-dobijecich-stanic/2026/11/Seznam_verDS_2026_10_31_v00.xlsx (downloaded and analysed 2026-12-19).
- [kurzy]: Mirror of the previous MPO release (stav k 31. 8. 2026), https://zpravy.kurzy.cz/875250-seznam-verejne-pristupnych-dobijecich-stanic-18-9-2026/
- [portal]: Portál veřejné správy, "Evidence čerpacích a dobíjecích stanic a výdejních jednotek", https://portal.gov.cz/sluzby-vs/S1232
- [ocm-terms]: Open Charge Map, Terms, https://openchargemap.org/about/terms
- [ocm-spec]: Open Charge Map OpenAPI spec (API key, fair use, bulk data), https://github.com/openchargemap/ocm-docs/blob/master/Model/schema/ocm-openapi-spec.yaml
- [ocm-export]: Open Charge Map data export, https://github.com/openchargemap/ocm-export (CZ folder and `referencedata.json` analysed 2026-12-19)
- [afir]: Regulation (EU) 2023/1804 (AFIR), Art. 2 and Art. 20, https://eur-lex.europa.eu/eli/reg/2023/1804/oj
- [ir655]: Commission Implementing Regulation (EU) 2025/655, https://eur-lex.europa.eu/eli/reg_impl/2025/655/oj
- [rtti]: Commission Delegated Regulation (EU) 2022/670, https://eur-lex.europa.eu/eli/reg_del/2022/670/oj
- [cz-nap]: Národní registr dopravních informací (Czech NAP), https://registr.dopravniinfo.cz/cs/ (sources list and changelog, content version 2026-12-14)
- [ocpi-readme]: OCPI repository README, https://github.com/ocpi/ocpi
- [ocpi-copyright]: OCPI 2.3.0 copyright, https://github.com/ocpi/ocpi/blob/2.3.0/release/core/copyright.asciidoc
- [ocpi-transport]: OCPI 2.3.0 transport and format, https://github.com/ocpi/ocpi/blob/2.3.0/release/core/transport_and_format.asciidoc
- [ocpi-locations]: OCPI 2.3.0 Locations module, https://github.com/ocpi/ocpi/blob/2.3.0/release/core/mod_locations.asciidoc
- [wattbox]: WattBox, https://wattbox.cz/
- [wattbox-blog]: WattBox, "6 nejlepších aplikací pro řidiče elektromobilu (2026)", https://wattbox.cz/blog/aplikace-pro-ridice-ev
- [wattbox-about]: WattBox, "O projektu", https://wattbox.cz/o-projektu/

[mpo-page]: https://mpo.gov.cz/cz/energetika/statistika/statistika-a-evidence-cerpacich-a-dobijecich-stanic/seznam-verejne-pristupnych-dobijecich-stanic--280706/
[kurzy]: https://zpravy.kurzy.cz/875250-seznam-verejne-pristupnych-dobijecich-stanic-18-9-2026/
[portal]: https://portal.gov.cz/sluzby-vs/S1232
[ocm-terms]: https://openchargemap.org/about/terms
[ocm-spec]: https://github.com/openchargemap/ocm-docs/blob/master/Model/schema/ocm-openapi-spec.yaml
[ocm-export]: https://github.com/openchargemap/ocm-export
[afir]: https://eur-lex.europa.eu/eli/reg/2023/1804/oj
[ir655]: https://eur-lex.europa.eu/eli/reg_impl/2025/655/oj
[rtti]: https://eur-lex.europa.eu/eli/reg_del/2022/670/oj
[cz-nap]: https://registr.dopravniinfo.cz/cs/
[ocpi-readme]: https://github.com/ocpi/ocpi
[ocpi-copyright]: https://github.com/ocpi/ocpi/blob/2.3.0/release/core/copyright.asciidoc
[ocpi-transport]: https://github.com/ocpi/ocpi/blob/2.3.0/release/core/transport_and_format.asciidoc
[ocpi-locations]: https://github.com/ocpi/ocpi/blob/2.3.0/release/core/mod_locations.asciidoc
[wattbox]: https://wattbox.cz/
[wattbox-blog]: https://wattbox.cz/blog/aplikace-pro-ridice-ev
[wattbox-about]: https://wattbox.cz/o-projektu/
