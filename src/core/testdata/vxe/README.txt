Default for all files
Driver number:	2

Box 1
Volume:		90	litres
Qa:		25
Ql:		10

Vent 1
Length:		15.6	cm
Area:		64	cm2
Qp:		80
Number of:	1
End correction:	0.732


No distinct rectangular vent setting. Only a switch between area and diameter. Not sure if it does anything else than change the input that calculates effective area.
This will have rounding error, but here are some area<>diameter pairs so you can check.
49.0 -> 7.9
64.0 -> 9.0
81.0 -> 10.2
100 -> 11.3

Volume on the Info page: it shows the EFFECTIVE volume, not the entered one. VituixCAD scales Vb up for box absorption, more as Qa goes down (entered 8.0 l at Qa 25 shows Vb=8.4 l; a high Qa shows 8.0 l). That is also why Qa shifts Fb with the same vent and Ql does not. txtBoxRVb in the .vxe is the entered (net) volume.
