# Car battery pricing

Logging EV charging on someone else's electricity supply and paying the supply owner for it at the night tariff price.

## Language

**Backup** (UI: _Záloha_):
A complete copy of all the app's data as a file on the phone, written automatically after every change or on demand, used to restore the data after a reinstall or on a new phone.
_Avoid_: Export, dump

**Statement** (UI: _Vyúčtování_):
A summary of one month's charging, sent to the supply owner.
_Avoid_: Export, invoice, report

**Session** (UI: _Nabíjení_):
One charging of the car, recorded with the inputs entered and the price and car parameters valid when it was logged. Belongs to the calendar month of the day charging started.
_Avoid_: Charge, entry, record

**Payment** (UI: _Platba_):
The supply owner being paid for one month's charging, with the date paid and the amount paid.
_Avoid_: Paid flag

**Car** (UI: _Auto_):
A vehicle charged from the supply, described by its name, usable battery capacity and charging losses.
_Avoid_: Vehicle, EV

**Charging losses** (UI: _Ztráty_):
The extra energy drawn from the supply on top of what ends up in the battery, as a percentage.
_Avoid_: Efficiency

**Price per kWh** (UI: _Cena za kWh_):
What the supply owner pays for 1 kWh at the night tariff, all night-tariff items included, VAT included.
_Avoid_: Tariff, rate

**Month total** (UI: _K úhradě_):
What is owed for one month's charging: the exact sum of its Sessions' costs (kWh × price), rounded once to whole CZK. Individual Session costs are never rounded before summing. This is the amount a Payment records.
_Avoid_: Sum, monthly amount

**Outstanding** (UI: _Zbývá zaplatit_):
The sum over all months of Month total minus what its Payment covered. A month whose Session was edited down after payment is overpaid, and its overpayment lowers Outstanding.
_Avoid_: Debt, balance
