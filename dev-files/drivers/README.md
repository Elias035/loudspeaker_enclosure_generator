# Test drivers

- `designs/`: one file per test design. In enc_gen, **Drivers → Import from datasheet → Open driver file…** adds all
  of a design's drivers at once.
- `single/`: one file per driver, the source for `designs/`. Datasheets are in `../VituixCAD/datasheets/`.

| # | Design | Drivers | Woofer in VituixCAD Enclosure database as |
|---|---|---|---|
| 01 | Full-range 4.5″ | Fostex FE126En | Fostex / FE126En |
| 02 | 2-way 4″ | Dayton ND105-8 + SB Acoustics SB21RDC-C000-4 | Dayton Audio / ND105-8 |
| 03 | 2-way 6″ | Dayton RS150-8 + SB Acoustics SB26STCN-C000-4 | Dayton Audio / RS150-8 |
| 04 | 2-way 6.5″ | Purifi PTT6.5W08-NFA-01 + Seas 27TAFC/G | Purifi Audio / PTT6.5W08-NFA-01 |
| 05 | 2-way 7″ | Scan-Speak 18W/8531G00 + R2904/700000 | Scan-Speak / 18W/8531G00 |
| 06 | 2-way 8″ | Dayton RS225-8 + RST28F-4 | Dayton Audio / RS225-8 |
| 07 | Sub 10″ | Dayton RSS265HF-4 | Dayton Audio / RSS265HF-4 |
| 08 | Sub 10″ | Dayton UMII10-22 | Dayton Audio / UMII10-22 (row appended to the database 2026-12-12; .vxd in `../VituixCAD/drivers_vxd/`) |
| 09 | Sub 12″ | Dayton RSS315HF-4 | Dayton Audio / RSS315HF-4 (database row is an older revision; current values in `../VituixCAD/drivers_vxd/`) |
| 10 | Sub 15″ | Dayton RSS390HO-4 | Dayton Audio / RSS390HO-4 |
| 11 | Sub 18″ | B&C 18SW115 (8 Ω) | B&C Speakers / 18SW115 |

Tweeters are not used by VituixCAD's Enclosure tool. Each file's `notes` lists the values read with assumptions.

To rebuild `designs/` after editing `single/`, combine the `drivers` arrays of the listed single files.
