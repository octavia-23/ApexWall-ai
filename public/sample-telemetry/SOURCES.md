# Real Sample Telemetry Provenance

All synthetic/generated sample CSVs have been replaced with authentic recorded telemetry from public MIT and CC-BY-4.0 datasets. Every paired preset compares two genuine laps from the same car, track, and session.

| Preset | File(s) | Car & Sim | Lap Time(s) | Dist (m) | Source & License |
| --- | --- | --- | --- | --- | --- |
| Spa-Francorchamps | `spa-gt3-motec.csv` (Driver), `spa-gt3-pro-reference.csv` (Ref) | Chevrolet Corvette C7.R · Assetto Corsa | 2:38.885 / 2:35.728 | 7,009 / 6,976 | `Nasim435/spa-francorchamps-lap-data` (MIT, 64 Hz shared memory downsampled to ~21 Hz) |
| Autodromo Nazionale Monza | `monza-gt3-motec.csv` (Driver), `monza-gt3-pro-reference.csv` (Ref) | BMW Z4 GT3 · Assetto Corsa | 1:53.250 / 1:51.896 | 5,769 / 5,758 | `dasgringuen/assettoCorsaGym` (CC-BY-4.0, KC Sim Racer MoTeC `.ld` 50 Hz -> 25 Hz, Laps 5 & 3) |
| Silverstone GP | `silverstone-gt3.csv` (Driver), `silverstone-gt3-pro-reference.csv` (Ref) | Porsche 911 GT3 R (2016) · Assetto Corsa | 2:20.188 / 2:18.737 | 5,806 / 5,803 | `Nasim435/Silverstone-GP-lap-data` (MIT, 64 Hz shared memory -> ~21 Hz) |
| Nürburgring Nordschleife | `nordschleife-gt3.csv` (Driver), `nordschleife-gt3-pro-reference.csv` (Ref) | Mercedes-Benz SLS AMG GT3 · Assetto Corsa | 8:35.797 / 8:27.781 | 20,732 / 20,720 | `Nasim435/Nordschleife-Lap-data` (MIT, 64 Hz shared memory -> ~8 Hz) |
| Red Bull Ring GP | `redbullring-gt3.csv` (Driver), `redbullring-gt3-pro-reference.csv` (Ref) | BMW Z4 GT3 · Assetto Corsa | 1:34.061 / 1:33.085 | 4,309 / 4,300 | `dasgringuen/assettoCorsaGym` (CC-BY-4.0, KC Sim Racer MoTeC `.ld` 50 Hz -> 25 Hz, Laps 1 & 4) |
| Imola | `imola-gt2.csv` (Driver), `imola-gt2-pro-reference.csv` (Ref) | Ferrari 458 GT2 · Assetto Corsa | 1:58.359 / 1:55.797 | 4,874 / 4,875 | `Nasim435/Imola-lap-data` (MIT, 64 Hz shared memory -> ~21 Hz) |
| Mount Panorama Bathurst | `bathurst-f4-iracing.csv` (Single lap) | FIA F4 · iRacing | 2:12.400 | 6,143 | Real iRacing `.ibt` extract (with measured shock travel & damper velocities) |
| Monza (2023 Q) | `monza-f1-verstappen-2023q.csv` (Single lap) | Red Bull RB19 · Formula 1 (FastF1) | 1:20.307 | 5,764 | Real FastF1 qualifying telemetry (Max Verstappen, Monza 2023 Q) |

## Channel Unit Conversions
- **Assetto Corsa Gym MoTeC `.ld`** (`monza`, `redbullring`): Direct native MoTeC units (`Ground Speed` km/h, `Throttle Pos`/`Brake Pos` %, `Steering Angle` deg, `CG Accel` G, `Tire Temp Middle` °C, `Tire Pressure` PSI, `Suspension Travel`/`Ride Height` mm). Distance is integrated from `Ground Speed × dt` using exact `.ldx` lap beacon boundaries.
- **`Nasim435` AC shared memory** (`spa`, `silverstone`, `nordschleife`, `imola`): `throttle`/`brake` scaled 0–1 → 0–100%; `susp_*` and `ride_height_*` scaled m → mm; `steer_angle` (normalized -1..1) scaled by `180°` wheel lock approximation; distance integrated from `speed_kmh × dt` across start/finish crossings at `(pos_x, pos_z) ≈ (0, 0)`.
- **iRacing `.ibt` & FastF1** (`bathurst`, `monza-f1`): Copied verbatim from `tests/fixtures/real-telemetry/`.
