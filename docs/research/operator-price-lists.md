# Public charging price lists: PRE, E.ON, ČEZ, Shell (Czech Republic)

Research for [#127](https://github.com/jiricmi/car-battery-pricing/issues/127). Sources read on 2026-12-30. Registered customer, Operator's own network, prices in CZK incl. VAT. Everything comes from the Operators' own documents unless marked **[secondary]**. "Not stated" means the documents read don't say.

## Summary

| Operator, plan without monthly fee | Band | kW, as defined by the Operator | CZK/kWh | Free min | CZK/min after |
|---|---|---|---|---|---|
| **PRE** CHARGE START (no PRE electricity/gas contract), from 2025-12-01 | AC | up to 49 | 9.00 | 180 | 1.00 |
| | DC | up to 149 | 12.00 | 60 | 2.00 |
| | UFC | over 149 | 14.00 | 30 | 2.00 |
| **PRE** CHARGE SILVER (PRE electricity/gas customers only), from 2025-12-01 | AC | up to 49 | 8.00 | 180 | 0.50 |
| | DC | up to 149 | 11.00 | 60 | 1.00 |
| | UFC | over 149 | 13.00 | 30 | 2.00 |
| **E.ON** Drive registered, from 2026-12-01 (same from 2027-01-01) | Group 1, AC connector | up to 100 | 9.50 day / 8.00 night | 480 | 2.00 day / 0 night |
| | Group 1, DC connector | up to 100 | 9.50 day / 8.00 night | 120 | 2.00 day / 0 night |
| | Group 2 | 101-200 | 13.00 day / 10.00 night | 60 | 2.00 |
| | Group 3 | 201-400 | 16.90 day / 12.00 night | 30 | 2.00 |
| **ČEZ** futurego Basic, from 2026-11-01, **ends 2026-12-31** | ≤ 49 kW | up to 49 | 9.90 | 480 | 2.00 |
| | ≤ 149 kW | 50-149 | 12.90 | 90 | 2.00 |
| | ≥ 150 kW | 150 and over | 15.90 | 45 | 2.00 |
| **ČEZ** futurego Basic, **from 2027-01-01** | < 49 kW | under 49 | 11.00 | 480 | 2.00 |
| | < 149 kW | 49 to under 149 | 14.00 | 90 | 2.00 |
| | ≥ 149 kW | 149 and over | 17.00 | 45 | 2.00 |
| **Shell** Recharge, payment card / QR (no plan or app price found), undated page | per site | 26 sites, up to 100-320 | 15.00 | not stated | not stated |
| | per site | 2 sites (60 and 80 kW) | 10.00 | not stated | not stated |

E.ON day is 8:00-20:00, night 20:00-8:00. No Operator states a cap on the minute fee.

| | Clock | Separate idle fee | Started minute | Rounding of amounts |
|---|---|---|---|---|
| PRE | Whole transaction, connector in to connector out | No, idle time is simply part of the same clock | Not stated | Not stated; computed from ex-VAT prices |
| E.ON | "Time spent charging"; start and end not defined | None listed | Not stated | Not stated |
| ČEZ | "Minute of charging"; from 2027 "from the start of the charging session" | Yes: 2.00/min from the 11th minute after charging ends | Counts as full | Not stated |
| Shell | Not stated | Not stated | Not stated | Not stated |

## PRE

Sources: [price list valid from 2025-12-01][pre-cur] (the one linked as "currently valid"), [plan page Silver][pre-silver], [plan page Start][pre-start], [terms and archive][pre-terms] (terms valid from 2023-07-01).

- **Which plan applies depends on the household's energy supplier.** Silver without a fee is only for customers taking electricity or gas from the PRE group. Everyone else gets START for free, or Silver for 150 CZK/month. The often quoted "Silver, no fee, 13 CZK UFC" is only half the story.
- Paid plans: Gold 150/month (PRE energy customers; AC 7 / DC 10 / UFC 12, minutes as Silver). Platinum 300/month (AC 7 / DC 10 / UFC 11; 240 / 90 / 60 free minutes; fees as Silver). Night 300/month (prices as Silver; AC 240 free minutes and no AC minute fee 22:00-6:00).
- Night exception: only in the paid Night plan.
- Bands are named by connector type. A DC connector of 49 kW or less isn't addressed explicitly ("AC up to 49 kW, DC up to 149 kW").
- **Clock** (plan page FAQ, "Jak funguje účtování času?"): a transaction has four parts (connecting, charging, end of charging, disconnecting), all four count, and time stops when the connector is unplugged.
- **VAT**: prices incl. VAT are "for orientation only", computed from ex-VAT prices and rounded. Example: 10.74 × 1.21 = 12.9954, not 13.00. The effect is under 1 %, and occasionally upwards (0.83 × 1.21 = 1.0043).
- Billed once per calendar month.
- Exceptions inside the network, in the [partner price list valid from 2026-12-17][pre-roam]: P+R Černý Most AC 8.00, 0.50/min after 12 hours; OREA hotels AC 8.00, no minute fee listed. THMP chargers follow the normal list.

## E.ON

Sources: [price list from 2026-12-01][eon-2612], [price list from 2027-01-01][eon-2701], [driver page][eon-page], [consumer terms from 2026-09-10][eon-terms], [article on the new structure][eon-new].

- One plan, no monthly fee.
- The group follows the **maximum power of the charging point**. AC/DC only decides the free minutes inside Group 1.
- **The price isn't fixed at the start**: a session crossing 8:00 or 20:00 is charged at both prices. kWh and duration alone therefore can't give the exact amount.
- **Contradiction** on Group 1 free minutes at night: the driver page says they aren't charged *but are used up*; the price list's footnote (in the unregistered section) says they are *not used up*. The registered section only gives a night fee of 0.00.
- The PDF calls itself informative; the price in the E.ON Drive app decides. The app shows the final price right after charging (price list; terms 3.6). Billed monthly.
- Partner chargers, marked (P), set their own price, shown only in the app.
- Terms 5.3: the time fee applies when "the length of charging" exceeds the limit. Whether plugged-in time after charging counts isn't stated.

## ČEZ (futurego)

Sources: [price page and archive][cez-page], [list from 2026-11-01][cez-2611], [list from 2027-01-01][cez-2701], [terms from 2026-04-01][cez-terms], [ČEZ explanation of the two fees][cez-fees].

- **Prices rise and band boundaries move on 2027-01-01.** A 149 kW connector goes from the middle band to the top one, a 49 kW one from the lowest to the middle one.
- Paid plans until 2026-12-31: Standard 100/month (9.90 / 12.40 / 12.40), Premium 300/month (9.90 / 11.40 / 11.40). From 2027-01-01: Standard 11.00 / 13.50 / 13.50, Premium 11.00 / 12.50 / 12.50. Minutes are the same in all plans.
- Band = output power of the **connector**. No night exception.
- **Two minute fees**: over the time limit, and idle from the 11th minute after charging ends. Idle can cost money even within the free minutes. Both may occur in one session, never for the same minute (fee explanation; list from 2027, III.9).
- The price is set by the moment charging starts, the connector, the plan and the kWh (terms 8.1). Charged right after the session.
- A new list must be published at least 15 days ahead (terms 12.3).

## Shell Recharge

Sources: [price page][shell-price] ([content as JSON][shell-json]; last modified 2026-12-23 per HTTP header, no validity date), [charging page][shell-page], [complaints procedure for ad hoc charging, 2024-05-25][shell-compl].

- Prices are **per site, not per band**: 15.00 everywhere except Penny Market Kostelec nad Labem (60 kW) and Shell Ústí nad Labem (80 kW) at 10.00. Every site is DC (CCS2).
- The page covers direct payment by card or QR. With another provider's card or app, that provider sets the price; the Shell fleet card follows its contract.
- No minute, idle or blocking fee is mentioned. That isn't proof there is none.
- **Own app**: the Shell Recharge app was reportedly switched off on 2026-02-01 **[secondary]** ([elektromobilni.pl][shell-app], about Poland, describes it as global). It is absent from the Czech App Store lookup. No Czech app price was found.

## How often the lists changed (2025-2026)

| Operator | Lists found, by validity date | Changes to own-network prices for the free plan |
|---|---|---|
| PRE | 2025-01-01, 2025-11-01, 2025-12-01 | None (same as the 2024-12-16 list); only Night and Platinum changed |
| E.ON | 2025-10-01, 2026-03-16, 2026-04-01 (announcement only), 2026-06-18, 2026-12-01, 2027-01-01 | One found: 2026-04-01, prices and band structure. Before 2025-10 not checked |
| ČEZ | 2025-01-01, 2025-11-01, 2026-02-21, 2026-04-01, 2026-06-01, 2026-10-01 (on cez.cz only), 2026-11-01, 2027-01-01 | 2025-11-01 (Kaufland discount dropped), 2026-04-01 (8/13/18 to 9.90/12.90/15.90), 2027-01-01 |
| Shell | No archive | Unknown |

Many new lists only change roaming prices.

## Against the band model in the map (#126)

Fits: PRE and ČEZ time limits (name, kW range, price, free minutes, fee per minute); rounding started minutes up (explicit at ČEZ); switching the band by hand.

Doesn't fit, or needs care:

1. **E.ON day/night**: two prices per band, switching mid-session, and a minute fee that is off at night in Group 1. One price per band can't express it. Using the day price errs on the high side.
2. **E.ON Group 1**: AC and DC share one kW range but have different free minutes, so Rated power alone can't always pick the band.
3. **Boundaries** need care at 49 / 50 / 149 / 150 kW: PRE puts 149 in DC, ČEZ does until 2026-12-31 and then moves it up.
4. **PRE idle time** is already inside the clock. If the Receipt's duration runs to unplugging, a separate idle amount would count it twice; if it only covers charging, the estimate can be too low.
5. **ČEZ idle fee** is separate and can apply within the free minutes; the duration alone doesn't reveal it.
6. **Shell** varies by site, and has no own-app price that we could find.
7. **Validity dates** matter: ČEZ changes two days after this was written.

## Not found or unverified

- PRE: rounding of started minutes; what duration the PRE CHARGE app shows (needs a look at a real Receipt).
- E.ON: started minutes, exact clock start and end, night free minutes (contradiction above).
- All: rounding of the final amount.
- Shell: minute or idle fees, app status in the Czech Republic, price history.

[pre-cur]: https://www.pre.cz/Files/emobilita/cenik/cenik-dobijeni-v-siti-pre-point-aktualne-platny/
[pre-silver]: https://www.pre.cz/cs/domacnosti/emobilita/verejne-dobijeni/pre-charge-silver-bp/
[pre-start]: https://www.pre.cz/cs/domacnosti/emobilita/verejne-dobijeni/pre-charge-start/
[pre-terms]: https://www.pre.cz/cs/domacnosti/emobilita/verejne-dobijeni/podminky-dobijeni-vozidel/
[pre-roam]: https://www.pre.cz/Files/emobilita/cenik/cenik_roaming_partner/
[eon-2612]: https://www.eon-drive.cz/api/media/file/2612_Cenik-dobijeni-E.ON-Drive.pdf?prefix=media
[eon-2701]: https://www.eon-drive.cz/api/media/file/2701_Cen%C3%ADk%20dob%C3%ADjen%C3%AD%20E.ON%20Drive-1.pdf?prefix=media
[eon-page]: https://www.eon-drive.cz/pro-ridice
[eon-terms]: https://www.eon-drive.cz/api/media/file/Obch_podm_E.ON-Drive-spotrebitel_2026_10.09.2026.pdf?prefix=media
[eon-new]: https://www.eon-drive.cz/nova-logika-nove-ceny-na-dobijecich-stanicich
[cez-page]: https://futurego.cz/cs/verejne-dobijeni/cenik
[cez-2611]: https://futurego.cz/webpublic/file/edee/futurego/prilohy/smlouvy/cenik_elektromobilita_10_2026_cz.pdf
[cez-2701]: https://futurego.cz/webpublic/file/edee/futurego/prilohy/smlouvy/cenik_elektromobilita_1_2027_cz.pdf
[cez-terms]: https://futurego.cz/file/edee/futurego/prilohy/smlouvy/opd_fo_po_registr-zk-platne-od-2026-04-01.pdf
[cez-fees]: https://www.cez.cz/cs/dopravni-sluzby-cez/elektromobilita/dobijeni/cenik-dobijeni
[shell-price]: https://www.shell.cz/dobijeni/cenik.html
[shell-json]: https://www.shell.cz/dobijeni/cenik.model.json
[shell-page]: https://www.shell.cz/dobijeni.html
[shell-compl]: https://www.shell.cz/shell-recharge/_jcr_content/root/main/section_2090024301/call_to_action/links/item0.stream/1723800789067/b1e9587860316e2f40ff78e3f9203e001f7be5ef/complaints-procedure-for-ad-hoc-recharging-of-electric-vehicles.pdf
[shell-app]: https://elektromobilni.pl/aplikacja-shell-recharge-wylaczona-klienci-skazani-na-posrednikow/
