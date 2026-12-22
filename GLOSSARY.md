# Car battery pricing

Logging EV charging at home and at public chargers, and showing what it cost per month. Who pays whom happens outside the app.

## Language

**Session** (UI: _Nabíjení_):
One charging of the car, either a Home Session or a Public Session. Belongs to the calendar month of the day charging started.
_Avoid_: Charge, entry, record

**Home Session** (UI: _Doma_):
A Session on the home supply, recorded with the inputs entered and the Price per kWh (and Battery, for battery percentages) valid when it was logged. Its cost is its kWh × that price.
_Avoid_: Home charge, private Session

**Public Session** (UI: _Veřejně_):
A Session at a charger away from home, recorded with the kWh and the amount from the Receipt, and optionally its Operator, Rated power and Place. Its cost is that amount, which can be zero for free charging.
_Avoid_: Public charge, external Session

**Receipt** (UI: _Doklad_):
What the user gets for a Public Session and copies its details from: the session screen of a charging app, or an invoice. Usually shows the kWh and the date; the amount, the Operator, the Place and the Rated power only sometimes. Whoever issued it doesn't matter to the app.
_Avoid_: Invoice, bill, screenshot

**Operator** (UI: _Provozovatel_):
The charging network that runs the charger of a Public Session, the brand on the charger (e.g. ČEZ, PRE, E.ON). Says where the car was charged, not who was paid. Optional.
_Avoid_: Distributor, provider, network operator (all of which also name the electricity distribution company)

**Rated power** (UI: _Výkon stanice_):
The maximum charging power of the charger of a Public Session in kW, as the Operator advertises it, not what the car actually reached. Optional.
_Avoid_: Speed, max speed, charging power

**Place** (UI: _Místo_):
A short description of where a Public Session happened, typed by the user or taken from a Receipt (e.g. "Humpolec, Shell u D1"). Optional.
_Avoid_: Location, station, address (all of which suggest a specific charger or address from a registry)

**Battery** (UI: _Baterie_):
The car's usable battery capacity and Charging losses, needed only to work out a Home Session's kWh from battery percentages.
_Avoid_: Car, vehicle, EV

**Charging losses** (UI: _Ztráty_):
The extra energy drawn from the home supply on top of what ends up in the battery, as a percentage.
_Avoid_: Efficiency

**Price per kWh** (UI: _Cena za kWh_):
What 1 kWh from the home supply costs at the night tariff, distribution, fees and VAT included, fixed monthly charges excluded.
_Avoid_: Tariff, rate

**Month total** (UI: _Celkem_):
What one month's charging cost: the exact sum of its Sessions' costs, Home and Public together, never rounded before summing.
_Avoid_: K úhradě, amount owed, sum

**Statement** (UI: _Vyúčtování_):
A summary of one month's charging, Home and Public, shared with whoever settles it.
_Avoid_: Export, invoice, report

**Backup** (UI: _Záloha_):
A complete copy of all the app's data as a file, written automatically to the Backup folder after every change or shared on demand, used to restore the data after a reinstall or on a new phone.
_Avoid_: Export, dump

**Backup folder** (UI: _Složka pro zálohy_):
The one folder the automatic Backup is written to: a folder the user picked once (on Google Drive, on the phone, anywhere the system picker offers), or a default folder on the phone until they do.
_Avoid_: Off-phone Backup, backup destination, cloud backup
