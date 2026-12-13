# Driver displacement estimate: calibration

When a driver has no `displacementL`, the app estimates it from the outline (see `src/core/driver.ts`):
each part's envelope × a fill factor.

| Part | Envelope | Fill |
|---|---|---|
| Basket (cone) | truncated cone from the basket Ø at the flange to the magnet Ø | 0.25 |
| Magnet (cone) | cylinder, magnet Ø × magnet depth | 0.9 |
| Body (cylinder) | cylinder, body Ø × mounting depth | 1.0 |
| Body (box) | box, body width × height × mounting depth | 1.0 (sealed, as a cylinder; not calibrated) |

Missing magnet sizes default to 70 % of the basket Ø and 45 % of the mounting depth (medians of the data
below: 0.59–0.88 and 0.38–0.49).

## Data

Scan-Speak publishes a *Cabinet Displacement Volume*, measured from the flange underside (Technical Note 08).
Outlines come from the same datasheets' drawings; magnet depths marked * were scaled from the drawing
(about ±2 mm).

| Driver | Mounting depth | Basket Ø | Magnet Ø | Magnet depth | Published L | Estimate L |
|---|---|---|---|---|---|---|
| 10F/8424G00 | 40 | 78 | 60* | 14* | 0.05 | 0.06 |
| 15M/4624G00 | 60.9 | 114 | 85 | 27.5* | 0.21 | 0.21 |
| 15W/8530K00 | 71 | 125 | 110 | 30* | 0.36 | 0.37 |
| 18W/8531G00 | 77.4 | 156 | 110 | 33* | 0.47 | 0.44 |
| 22W/8534G00 | 84.5 | 184.7 | 109* | 32* | 0.55 | 0.50 |
| 22W/8857T00 | 111 | 194.1 | 141.6 | 54.5 | 1.04 | 1.09 |
| 26W/8861T00 | 124.2 | 228.1 | 141.6 | 57* | 1.31 | 1.27 |
| 26W/4558T00 | 135.15 | 239 | 145* | 59* | 1.35 | 1.44 |
| 32W/4878T00 | 150.6 | 290.5 | 200.5 | 62.2 | 2.65 | 2.83 |

Cone drivers fit within ±10 % with basket 0.25 / magnet 0.9, except the smallest (10F, +20 %: 0.06 against 0.05 L). The earlier factors (0.5 / 0.9) overestimated
every driver, by 26–69 %.

| Tweeter | Mounting depth | Body Ø | Published L | Full cylinder L | Fill |
|---|---|---|---|---|---|
| D2608/913000 | 30.3 | 72 | 0.13 | 0.123 | 1.05 |
| R2904/700000 | 33.6 | 83.9 | 0.12 | 0.186 | 0.65 |

Cylinder is for drivers with a **sealed back** (dome tweeters, compression drivers, AMTs, closed-back
midranges): with no open space inside, the body counts as solid, 1.0. The D2608 agrees (1.05); the R2904 comes
out 0.07 L too large (0.19 against 0.12 L). Cone is only for drivers with an **open** basket, the case the basket
factor (0.25) was fitted to; a closed-back driver entered as a cone would be underestimated. The tests in
`src/core/core.test.ts` hold the estimate to these factors.

## Pro drivers (not fitted)

FaitalPRO (`NET Air Volume filled by Loudspeaker`) and SB Audience (`NET Air Volume filled by driver`) publish
the same kind of figure. The estimate falls short for these pro woofers, more so the bigger they are:

| Driver | Mounting depth | Basket Ø | Magnet Ø | Magnet depth | Published L | Estimate L |
|---|---|---|---|---|---|---|
| FaitalPRO 10RS430 | 119.4 | 228 | 181 | 53.5 | 2.0 | 1.78 (−11 %) |
| SB Audience ROSSO-15W400 | 155.5 | 359.4 | 200 | 39* | 4.37 | 2.94 (−33 %) |
| FaitalPRO 15PR400 | 151.9 | 354 | 150 | 57* | 3.7 | 2.1 (−43 %) |
| SB Audience NERO-18SW1900D | 242 | 428 | 250 | 86* | 13.95 | 7.40 (−47 %) |

Heavy die-cast pro baskets may be fuller than hi-fi baskets, or these makers may measure differently (they
don't say how). Not fitted yet: the app uses the published figure when there is one, so only pro drivers
without a figure get the low estimate.

Not used: 18WU/8741T00 (0.45 L), whose horn-shaped motor fits neither outline.
