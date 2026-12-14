# Bass-reflex vent geometry and losses: research literature

Dec 14, 2026 · @Elias

End corrections are well quantified for round, flanged, thick-walled and flared vent ends and for steps into a narrow box, but only thinly for slots formed by panels and for obstacles facing an opening. Flow losses are governed by particle excursion relative to edge radius and diameter, and rounding or flaring the ends delays them by roughly 10 dB. Sources span loudspeaker papers and Helmholtz-resonator, duct, woodwind, thermoacoustic and synthetic-jet research; a = vent radius, D = diameter, and figures marked *computed here* are derived from the cited formulas or from this review's own numerical solutions (see Computed checks).

## Headline numbers

| Quantity | Value | Source |
| --- | --- | --- |
| End correction, thin free end | 0.6133a | Levine, Schwinger 1948 |
| End correction, end flush in a large baffle | 0.8216a | Norris, Sheng 1989 |
| Thick wall or finite flange, outer radius b | 0.6133a at a/b = 1 rising to 0.8216a; closed-form fit | Dalmont, Nederveen, Joly 2001 |
| Bellmouth lip of radius 4a | 2.32a (free) measured from the end of the straight part; the flare counts for less than its length | Selamet, Ji, Kach 2001 |
| Flat opening, side ratio 10 | about 0.74 × the equal-area circle (*computed here*, matches a Mechel-based example) | Rayleigh; Mechel |
| Vent flush into a box section of equivalent radius b | 0.82a \[1 − 1.35(a/b) + 0.31(a/b)³\] | Kergomard, Garcia 1987 |
| Sharp 90° mitre bend | path shortened by 0.36–0.39 × D | Coltman 2006; Dequand et al. 2003 |
| Best flare vs straight vent | at least 10 dB more drive before audible noise; 1–3 dB lost if under- or over-flared | Bezzola, Devantier, McMullin 2019 |
| Chuffing onset, Ø90 mm vent, flare radius 10/25/35/50 mm | about 8/13/17/23 m/s (by ear, not peer-reviewed) | Collo 2005 |
| Nonlinear loss onset at a tube end, edge radius 0 / 0.125a / 0.5a | below 0.5 / about 7 / about 10 m/s | Atig, Dalmont, Gilbert 2004 |
| 1 mm × 45° chamfer on a 12 mm neck | nonlinear onset 10.6 dB higher | Jun et al. 2025 |
| Jet formation | stroke (2ξ) above 0.5 D (round), above about π × width (slot) | Holman et al. 2005 |
| Quasi-steady loss, sharp thin end | Znl/Zc = 0.42 v/c | [Peters et al. 1993](https://resolve.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/damping-and-reflection-coefficient-measurements-for-an-open-pipe-at-low-mach-and-low-helmholtz-numbers/176F64F8EDC5D7B2E8C2777D6FAA6FE2); Atig et al. 2004 |
| Turbulent wall layer | Stokes-layer Reynolds number 500–854, about 17–20 m/s at 30 Hz (*computed here*) | Eckmann, Grotberg 1991 |
| Vent mass vs drive level | essentially constant; within 2 dB for straight and optimally flared vents | Bezzola, Kubota, Devantier 2020 |

## Loudspeaker vent research

Rounding or flaring the vent ends delays flow separation, so noise and compression set in at higher levels. The best measured flares allow about 10 dB more drive than a straight tube before port noise is audible.

| Source | What was varied | Main quantitative findings |
| --- | --- | --- |
| Small, [Vented-box loudspeaker systems, Parts I–IV](https://www.aes.org/e-lib/browse.cfm?elib=1967), JAES 21, 1973 | Lumped model with absorption, leakage and vent losses (QA, QL, QP) | The loss model most design tools still use. Part IV separates absorption, leakage and vent losses from impedance measurements. |
| Backman, [The nonlinear behavior of reflex ports](https://www.aes.org/e-lib/browse.cfm?elib=7767), AES 98th Conv., 1995 | Vents of various shapes | Compares noise, harmonic distortion and flow resistance. Careful shaping widens dynamic range a lot; small irregularities raise nonlinearity sharply. |
| Vanderkooy, [Loudspeaker ports](https://aes.org/publications/elibrary-page/?id=7256), AES 103rd Conv., paper 4523, 1997 | Flared ends, tapered vents; a model for varying cross-section | Flared ends help, but losses and distortion remain at high level. A gently tapered vent behaves better. |
| Vanderkooy, [Nonlinearities in loudspeaker ports](https://www.aes.org/e-lib/browse.cfm?elib=8432), AES 104th Conv., paper 4748, 1998 | Jets, compression, rectification; linear behaviour of varying-section vents | Simplified nonlinear vent model. Measured exit velocity profiles, with a near-field theory that contradicts the piston-in-baffle picture. |
| Roozen, Bockholts, van Eck, Hirschberg, [Vortex sound in bass-reflex ports of loudspeakers, Parts I–II](https://research.tue.nl/en/publications/vortex-sound-in-bass-reflex-ports-of-loudspeakers-part-ii-a-metho/), JASA 104(4):1914–1924, 1998 | Edge rounding radius; point of flow separation | Blowing noise comes from vortex shedding at the vent ends. Separation depends more on particle displacement than on velocity. A Strouhal number built on the edge radius of curvature flags the onset of severe shedding. |
| Roozen, Vael, Nieuwendijk, [Reduction of bass-reflex port nonlinearities by optimizing the port geometry](https://aes.org/publications/elibrary-page/?id=8519), AES 104th Conv., paper 4661, 1998 | Rounded ends; converging–diverging vents | Noise depends on separation strength, vent radiation efficiency and pipe-resonance Q. Best: a contour that diverges slowly from the centre to both ends, with moderate end radii. |
| Salvatti, Devantier, Button, [Maximizing performance from loudspeaker ports](https://aes.org/publications/elibrary/elibrary-page/?id=11094), JAES 50(1/2):19–45, 2002 (convention version 1998, paper 4855) | Flare radius, symmetry, flanges; hot-wire and microphone; 1.25–40 V in 6 dB steps | Defines the normalized flare rate NFR = L / (2 · flare radius): 0 is straight, 1 fully flared. Generous flares give most output at low and moderate levels; at very high levels the straight vent compressed least, so a moderate flare is the compromise. The straight vent started about 2 dB lower in output. Uses δ = 0.61a (free end) and 0.85a (flanged end). |
| Rapoport, Devantier, [Analysis and modeling of the bi-directional fluid flow in loudspeaker ports](https://aes.org/publications/elibrary-page/?id=12851), AES 117th Conv., paper 6194, 2004 | Six profiles: CFD, prototypes, listening tests | Straight vents shed vortices at the ends; generous flares move them toward the centre. A moderately flared vent gave the most output and least compression ([US7890312](https://patents.google.com/patent/US7890312)). Compression and distortion did not fully predict listening results. |
| Backman, CFD of ported boxes: [AES 140th, 9541](https://aes2.org/publications/elibrary-page/?id=18239) (2016), [AES 141st, 9617](https://www.aes.org/e-lib/browse.cfm?elib=18421) (2016), [AES 142nd, 9697](https://aes2.org/publications/elibrary-page/?id=18575) (2017) | Unlined vs lined boxes; drive amplitude | Vortices form at the vent ends at fairly low velocities, and inside unlined boxes even at small volume velocities. Damping material placement changes them. The vent nonlinearity shows in the load the driver sees at Fb. |
| Garcia-Alcaide et al., [Numerical study of the aerodynamics of sound sources in a bass-reflex port](https://doi.org/10.1080/19942060.2016.1277166), Eng. Appl. Comput. Fluid Mech. 11(1):210–224, 2017 (open access) | Ø60 mm vent, 5 mm edge radius, Fb ≈ 50 Hz; OpenFOAM, k-ω SST, moving-mesh woofer | Vortices form at both ends and excite the pipe resonance impulsively. Noise in the 1–1.5 kHz band rose from about 7 to 20 dB, in simulation and measurement. |
| Button, Lambert, Brunet, Bunning, [Characterization of nonlinear port parameters in loudspeaker modeling](https://aes.org/publications/elibrary-page/?id=19788), AES 145th Conv., paper 10062, 2018 | Several boxes and vents | A method to extract vent mass and resistance as functions of box pressure and vent velocity. |
| Bezzola, [Optimal bass reflex loudspeaker port design](https://www.comsol.com/paper/download/679311/bezzola_paper.pdf), COMSOL Conf. 2018; Bezzola, Devantier, McMullin, [Loudspeaker port design for optimal performance and listening experience](https://aes.org/publications/elibrary-page/?id=20683), AES 147th Conv., paper 10311, 2019 | Continuously flared vents with length/throat ratios 2:1, 3:1 and 4:1, 3D printed, tuned to 30–40 Hz | Optimal flare = flattest particle-velocity profile across the exit in a linear FEM solve. At noise onset it plays 1–3 dB louder than slightly under- or over-flared vents and at least 10 dB louder than straight ones. A 2 mm (3.3 %) change of throat Ø cost 0.8–3 dB. |
| Lazar, Kubota, [Analysis of a vented-box loudspeaker system via the impedance function](https://aes.org/publications/elibrary-page/?id=20570), AES 147th Conv., eBrief 547, 2019 | Lumped model with five loss elements | Each loss element changes the impedance fit in its own way, so all five can be fitted from one measured impedance. |
| Bezzola, Kubota, Devantier, [Acoustic mass and resistance as function of drive level for straight, bent, and flared loudspeaker ports](https://aes2.org/publications/elibrary-page/?id=20960), AES 149th Conv., paper 10423, 2020 | Straight, bent and flared vents vs drive level | Vent mass stays essentially constant with level; resistance rises with level, tracking compression and noise. Missing flares and bends make it worse. Straight and optimally flared vents stay within 2 dB in mass and resistance. |
| Hari, Michael (Yorkville), [Exploring asymmetric vent designs in loudspeaker systems](https://comsol.fr/paper/download/1443022/exploring-asymmetric-vent-designs-in-loudspeaker-systems_a-combined-comsol-and-experimental-approach.pdf), COMSOL Conf. (c. 2024) | Asymmetric flared corner vent vs a straight 7 in vent of the same length, 30 L box | The flared vent tuned to 52.5 Hz, the straight one to 65.5 Hz; FEM matched measured impedance within about 2 Hz. They base end corrections on the throat Ø, not the mouth. |

Klippel's large-signal identification reports the same pattern as Bezzola 2020: Fb barely moves with amplitude, while the box Q falls as the vent resistance rises with box pressure ([Klippel](https://klippel.de/know-how/measurements/transducer-parameters/parameters-of-the-enclosure.html)).

Not peer-reviewed, but measured: Collo's 2005 tests of Ø90 mm vents with 300 mm acoustic length, judged by ear in a room. Chuffing began at about 8, 13, 17 and 23 m/s for flare radii of 10, 25, 35 and 50 mm; unflared vents chuffed at every usable level ([diyAudio thread](https://www.diyaudio.com/community/threads/flared-ports-and-turbulence.64528/)). He took physical length = acoustic length + half the flare radius per flared end, a common rule ([subwoofer-builder.com](https://subwoofer-builder.com/port-flares.htm)).

Patents show shapes in production: smoothly flared ends ([Bose US5714721](https://patents.google.com/patent/US5714721)), flaring over much of the length ([US5892183](https://patents.google.com/patent/US5892183)), flares shaped from a pressure-gradient limit ([US7711134](https://patents.google.com/patent/US7711134)) and open ends with varying wall curvature ([US9241211](https://patents.google.com/patent/US9241211)).

## End corrections of vent terminations

For a straight round vent the classic limits are exact: 0.6133a for a thin free end and 0.8216a in an infinite baffle (a = vent radius). Wall thickness, finite baffles, rounded lips and flares move the value between, and well beyond, these limits.

| Termination | End correction δ per end | Source |
| --- | --- | --- |
| Thin wall, unflanged (free inner end) | 0.6133a; with frequency 0.6133a − 0.1168a·(ka)² for ka < 0.5 | Levine, Schwinger, [On the radiation of sound from an unflanged circular pipe](https://link.aps.org/doi/10.1103/PhysRev.73.383), Phys. Rev. 73:383, 1948; frequency fit by Davies et al. as cited in Selamet 2001 |
| Infinite flange (flush in a large baffle) | 0.8216a (Rayleigh's piston estimate 8/(3π)a = 0.85a is 3 % high); with frequency 0.8217a − 0.367a·(ka)² (fit by Peters et al.) | Norris, Sheng, [Acoustic radiation from a circular pipe with an infinite flange](<https://doi.org/10.1016/0022-460x(89)90756-6>), JSV 135(1):85–93, 1989; Nomura et al., [J. Phys. Soc. Japan 15:510](https://www.jstage.jst.go.jp/article/jpsj1946/15/3/15_3_510/_article/-char/en), 1960 |
| Thick wall, outer radius b (a finite flange) | Formula below: 0.6133a at a/b = 1 rising to 0.8216a as a/b → 0 | Dalmont, Nederveen, Joly, [Radiation impedance of tubes with different flanges](https://opact.sdu.edu.tr/vufind/SummonRecord/FETCH-LOGICAL-c315t-65d65f6dd4f7bf926328c505e804a3b40759f4eb8b02ee2eb195102caf07dfb53), JSV 244(3):505–534, 2001; theory by Ando (Acustica 22:219, 1969), confirmed by [Peters et al. 1993](https://resolve.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/damping-and-reflection-coefficient-measurements-for-an-open-pipe-at-low-mach-and-low-helmholtz-numbers/176F64F8EDC5D7B2E8C2777D6FAA6FE2) |
| Large finite flange or baffle of radius b | Low-frequency value from the formula below; once the flange diameter nears half a wavelength (kb ≈ π/2), transverse resonances make δ vary irregularly (for b = 5a, δ peaks near ka ≈ 0.3) | Dalmont et al. 2001; Nederveen 2011 |
| Rounded (bellmouth) lip of radius r | Measured from the end of the straight part, δ grows with r: 2.32a unflanged and 2.37a flanged at r = 4a. So δ − r < 0: the rounded part counts for less than its axial length | Selamet, Ji, Kach, [Wave reflections from duct terminations](https://mae.osu.edu/sites/default/files/2021-11/J44.pdf), JASA 109(4):1304–1311, 2001 |
| Edge radius 0.5a on a 4.5 mm thick lip | Low-amplitude δ lies between the unflanged and flanged values | Atig, Dalmont, Gilbert, [Termination impedance of open-ended cylindrical tubes at high sound pressure level](https://doi.org/10.1016/j.crme.2004.02.008), C. R. Mécanique 332:299–304, 2004 |
| Short cone from radius a to b, length Lc | Formula below (plane-wave estimate). It runs low once (b − a)/Lc > 0.1 because radial flow adds inertance: for one short horn the full calculation gave 1.1a against 0.9a from the plane-wave formula | Nederveen, [Effect of transverse acoustic flow on the input impedance of rapidly flaring horns](https://doi.org/10.2478/v10168-011-0038-4), Archives of Acoustics 36(3):533–544, 2011 |
| Pipe protruding a length le through a rigid wall | δ oscillates with ka, with period about π/\[(le + δ)/a\]; the oscillation fades as le/a grows | Selamet et al. 2001 |
| Pipe cut obliquely to its flange (up to 75°) | δ and reflection computed against angle with modal-BEM; results differ notably from older literature | Su, Yang, Morgans, [Low-frequency acoustic radiation from a flanged circular pipe at an inclined angle](https://doi.org/10.1121/10.0009586), JASA 151(2):1142–1157, 2022 |
| Square pipe | Equal-area radius √(S/π) in the Levine–Schwinger value fitted measured standing waves (R² ≥ 0.997) | Coyle et al., [Comparing classical and empirical end correction models](https://doi.org/10.1051/aacus/2025058), Acta Acustica 9:71, 2025 |

Dalmont, Nederveen and Joly give for a pipe of inner radius a and outer radius b (δ0 = 0.6133, δ∞ = 0.8216):

```latex
\frac{\delta}{a} = \delta_\infty + \frac{a}{b}\,(\delta_0 - \delta_\infty) + 0.057\,\frac{a}{b}\left[1 - \left(\frac{a}{b}\right)^{5}\right]
```

The same paper fits formulas for circular, square, spherical and cylindrical flanges, the IEC loudspeaker test baffle, short flaring horns and a disk above the open end, all from finite-difference solutions checked by measurement.

Nederveen's plane-wave length correction for a cylinder of radius a ending in a short cone of length Lc and mouth radius b (δb = 0.613b for a free mouth):

```latex
\Delta L = \frac{a}{b}\left[L_c + \frac{a}{b}\,\delta_b\right]
```

One trend matters for flared vents: a flare adds effective length, but less than its axial length, and the end correction should be referred to the end of the straight part. Hari and Michael (section above) reached the same conclusion: compute from the throat, not the mouth. The rule of thumb of adding half the flare radius per flared end sits close to Selamet's r = 4a result, where the flare counts about 0.43 r beyond the plain end correction.

## Cross-section shape: slots and rectangles

A flatter opening has a smaller end correction than a round one of the same area, and more wall per unit area, so more friction. A panel that continues past the opening acts as a mirror and raises the end correction again.

| Effect | Quantitative result | Source |
| --- | --- | --- |
| End correction vs aspect ratio, flanged and unflanged rectangular ducts | A square behaves almost exactly like a circle; δ falls as the aspect ratio rises (computed for 1–4 over ka 0–4) | Duan, Kirby, [A hybrid finite element approach to modeling sound radiation from circular and rectangular ducts](https://doi.org/10.1121/1.3699196), JASA 131(5):3638–3649, 2012 |
| Square pipe, measured | The equal-area radius √(S/π) in the circular formula fitted measured standing waves | Coyle et al. 2025 (previous section) |
| Rectangular holes in plates | Ingard's series for rectangular holes in rectangular cells, side ratios 0.1–10. A single fit, ε ≈ ε0(1 − 1.33√φ − 0.07φ + 0.40φ^1.5) with ε0 = 8√S/(3π^1.5), covers all shapes except slit-like ones (φ = open-area ratio) | Ingard, [On the theory and design of acoustic resonators](https://www.scilit.net/publications/238bcd370b501b2e1ed8dd8a66a75b22), JASA 25(6):1037–1061, 1953; Jaouen, Chevillotte, [Length correction of 2D discontinuities or perforations](https://arxiv.org/abs/1804.09391), arXiv 2018 |
| Elongated (elliptical) opening in a thin plate | Rayleigh's conductivity K = πa/F(e) gives this end correction relative to an equal-area circle: 0.97 at side ratio 2, 0.88 at 4, 0.74 at 10, 0.62 at 20, 0.51 at 40 (ratios computed here from the formula) | Rayleigh, *The Theory of Sound*, vol. 2, §306 |
| Rectangular duct end, Mechel's formula | A 100 cm² duct with side ratio 10 and 50 cm length tunes like a 48.8 cm round equivalent, i.e. about 0.74 of the round end correction, matching the Rayleigh ratio above | Mechel (ed.), *Formulas of Acoustics*, Springer; worked by B. Kolbrek on [diyAudio](https://www.diyaudio.com/community/goto/post?id=4013435) |
| Viscous and thermal loss in any cross-section | Generalized narrow-and-wide-tube theory; at vent sizes the loss depends mainly on perimeter over area | Stinson, [The propagation of plane sound waves in narrow and wide circular tubes, and generalization to uniform tubes of arbitrary cross-sectional shape](https://www.ece.uvic.ca/~bctill/papers/numacoust/Stinson_1991.pdf), JASA 89(2):550–558, 1991; Tijdeman, JSV 39(1):1–33, 1975 |
| Flat-oval and slit-like tubes, measured | Use an equivalent radius 2·area/perimeter. Parallel plates with gap h propagate almost like a round tube of radius h | Richards, [Propagation of sound waves in tubes of noncircular cross section](https://ntrs.nasa.gov/citations/19870004851), NASA TP-2601, 1986 |

Two modelling consequences follow from these results; the numbers are computed here, not quoted.

- **Friction.** In the wide-tube limit, the vent's viscous resistance relative to its mass reactance is (perimeter/area) × δν/2, with δν = √(2ν/ω) ≈ 0.4 mm at 30 Hz. A Ø90 mm tube gives Q ≈ 110 from wall friction alone. At equal area a slot has (n + 1)/√(πn) times the perimeter (side ratio n): 1.41× at n = 4, 1.96× at n = 10, 2.65× at n = 20, so its friction Q drops in proportion.
- **Panels as mirrors.** When a slot's wall is a box panel that continues beyond the opening, the image of the slot in that panel doubles its height. A slot h × W along one panel therefore radiates like a 2h × W opening. A slot spanning the full inside width opens into a two-dimensional channel, and its inner end correction grows with the logarithm of box height over slot height. Both effects make a slot tune lower than the equal-area round formula. The step formulas in the obstruction section show the trend for the channel case, though they were derived for circular and square ducts.

Whether a flat slot gets noisy sooner than a round vent is not settled by the literature found. Synthetic-jet data put jet formation at a longer stroke for slots (about π × slot height) than for round holes (half the diameter), which at equal area favours the slot; its extra wall and corners add loss instead (see the flow-loss section).

## Vent profile: tapers, flares and bends

For a vent whose section varies along its length, the tuning is set mainly by its length, its narrowest section and the air volume it holds; the exact contour adds only a small, bounded correction. The contour matters far more for flow: separation in the widening part starts once the particle excursion reaches about the throat diameter, and earlier for steeper tapers.

| Source | Geometry | Quantitative findings |
| --- | --- | --- |
| Mercier, Marigo, Maurel, [Influence of the neck shape for Helmholtz resonators](https://doi.org/10.1121/1.5017735), JASA 142(6):3703–3714, 2017 | Necks of arbitrary shape, asymptotic homogenization | One parameter sets the resonance. It depends on neck length, minimum opening and the air volume inside the neck; the shape itself adds a weak, explicitly bounded dependence. |
| Tang, [On Helmholtz resonators with tapered necks](https://doi.org/10.1016/j.jsv.2003.11.032), JSV 279(3–5):1085–1096, 2005 | Necks narrowing away from the cavity | Theory predicts the resonance within engineering tolerance, better for longer tapers. Tapering improves absorption, more so for longer tapers. |
| Goates, Calton, Sommerfeldt, Copley, [Modeling acoustic resonators using higher-order equivalent circuits](https://physics.byu.edu/docs/publication/3361), Noise Control Eng. J. 67(6), 2019 | Tapered, curved and straight neck segments chained as 1D elements | Resonances within 3 % of measurement, most within 1 %. A lumped model using the average neck length and area missed one tapered, curved neck by 14 % (124 Hz predicted vs 109 Hz measured). |
| Nederveen 2011; Selamet et al. 2001 (end-correction section) | Short cones and bellmouths | A flare adds effective length, but less than its axial length; plane-wave formulas run low when the flare opens fast. |
| Oosterhuis, Bühler, Wilcox, van der Meer, [A numerical investigation on the vortex formation and flow separation of the oscillatory flow in jet pumps](https://doi.org/10.1121/1.4916279), JASA 137(4):1722–1731, 2015; same group, [design guidelines](https://arxiv.org/abs/1508.05119), 2015 | Conical tapers 3–20° with rounded waists, oscillating flow (thermoacoustic jet pumps) | Losses collapse when the displacement amplitude ξ is scaled by the waist diameter, KC = ξ/D. Below KC ≈ 0.5 there is no vortex shedding. Separation with alternating shedding sets in when KC · α > 0.7 (α = taper half-angle in radians). Petculescu and Wilen's measurements matched steady-flow loss data only up to about 10° taper. |
| Timmer, Oosterhuis, Bühler, van der Meer, Wilcox, [Characterization and reduction of flow separation in jet pumps for laminar oscillatory flows](https://arxiv.org/abs/1601.00522), 2016 | 15° taper; smoother waist-to-cone transitions | Separation at KC ≈ 2.1; performance already falls from KC ≈ 1.3 as partial separation starts. A longer, smoother transition from the throat pushes separation to larger amplitudes and shortens it. |
| Oosterhuis, Verbeek, Bühler, Wilcox, van der Meer, [Flow separation and turbulence in jet pumps for thermoacoustic applications](https://doi.org/10.1007/s10494-016-9731-8), Flow Turbul. Combust. 98:311–326, 2017 | Experiments, hot-wire anemometry | Separation onset follows the critical Reynolds number for oscillatory pipe flow; turbulence can reduce separation compared with laminar flow. |
| King, [Time-resolved PIV and pressure measurements of oscillating and pulsating flow in a diffuser](https://core.ac.uk/download/19681963.pdf), MS thesis, Utah State Univ., 2008 | 20° and 30° diffusers, Stokes-layer Reynolds number 380–740 | Minor losses in oscillating flow through a diffuser can be smaller or larger than steady-flow values. |
| Coltman, [Acoustic properties of miter bends](https://ccrma.stanford.edu/marl/Coltman/documents/Coltman-1.44.pdf), 2006; Dequand et al., Acoustics of 90 degree sharp bends, Parts I–II, Acta Acustica, 2003–2004 | Sharp 90° mitre bend in a 17.9 mm tube | The bend shortens the acoustic path by 0.36 × inner diameter (measured), against 0.39 × from Dequand's data. A toroidal bend also lowers inertance slightly. |
| De Bie, Denayer, Deckers, [Length correction factor for folded quarter-wavelength resonators](https://doi.org/10.1051/aacus/2025022), Acta Acustica 9:38, 2025 | One sharp 90° fold in narrow rectangular channels | A fold always shortens the effective length, more for wider channels. A fitted correction cut the frequency error from 6.3 % to 0.35 %. Fitted only for widths up to 6 mm. |
| Nederveen, [Influence of a toroidal bend on wind instrument tuning](https://doi.org/10.1121/1.424374), JASA 104(3):1616, 1998; Félix, Dalmont, Nederveen, [Effects of bending portions of the air column](https://doi.org/10.1121/1.3699267), JASA 131(5):4164–4172, 2012 | Toroidal bends | Bends reduce inertance by up to about 10 cents in tuning; narrowing the bore in the bend compensates. Multimodal theory shows curvature can raise or lower resonances, frequency-dependently. |
| Cai, Mak, Shi, [An extended neck versus a spiral neck of the Helmholtz resonator](https://research.polyu.edu.hk/en/publications/an-extended-neck-versus-a-spiral-neck-of-the-helmholtz-resonator/), Applied Acoustics 115, 2017 | Spiral and extended necks | A spiral neck is modelled as an equivalent straight neck; a length correction factor covers non-planar effects. |

For scale (computed here): at Fb = 30 Hz and 17 m/s peak, the particle excursion ξ = v/ω is about 90 mm, so a Ø90 mm vent runs at KC ≈ 1.0; at 40 m/s it reaches KC ≈ 2.4. Loudspeaker vents therefore work in the same regime where jet-pump studies find vortex shedding and separation. The jet-pump criterion KC · α > 0.7 then suggests half-angles below about 17° at KC 2.4 to avoid separation, if it transfers from these laminar, lower-Reynolds-number studies.

## Obstructions and nearby walls

A surface facing a vent opening adds inertance and lowers the tuning; a narrow box section around the opening, or a neighbouring vent, removes some end correction and raises it, though in a closed box the moving box air adds some mass back (see Computed checks below). Both effects are well quantified for Helmholtz necks and woodwind tone holes, but no study was found that measures a vent end facing a driver magnet.

| Situation | Quantitative result | Source |
| --- | --- | --- |
| Disk or pad of radius rd at height h above a tube end of radius a | Extra end correction Δ = a / \[3.5 (h/a)^0.8 (h/a + 3w/a)^−0.4 + 30 (h/rd)^2.6\], w = rim thickness. Fitted to finite-difference solutions checked by measurement, for woodwind pad geometries | Dalmont, Nederveen, Joly 2001 (end-correction section), as quoted in Lefebvre, [Computational acoustic methods for the design of woodwind instruments](https://escholarship.mcgill.ca/downloads/5999n368h), PhD thesis, McGill, 2010 |
| Second plate a small gap in front of 10 mm orifices | Gaps of 0.1–0.6 mm: the smallest gap blocks the flow (high impedance, little absorption); impedance falls as the gap grows to about 0.5 mm | Birnbach, Śliwiński, Zachara, [Acoustic impedance variations of Helmholtz resonators of two plates with orifices](https://acoustics.ippt.pan.pl/index.php/aa/article/download/473/404/781), Archives of Acoustics 29(2):147–154, 2004 |
| Neck of radius a opening into a coaxial cavity or tube of radius b | δ = 0.82a \[1 − 1.35(a/b) + 0.31(a/b)³\]: 0.71a at a/b = 0.1, 0.55a at 0.25, 0.30a at 0.5, about 0 at 1 | Kergomard, Garcia, [Simple discontinuities in acoustic waveguides at low frequencies](https://scilit.com/publications/d7212c569ca4ffe61b2ada036ea846eb), JSV 114(3):465–479, 1987; as used by Jiménez et al., [Ultra-thin metamaterial for perfect and omnidirectional sound absorption](https://arxiv.org/abs/1606.07776), 2016 |
| Neck opening through the side wall of a duct of radius rs | δ = 0.82a \[1 − 0.235(a/rs) − 1.32(a/rs)² + 1.54(a/rs)³ − 0.86(a/rs)⁴\] | Dubos et al., Acta Acustica 85:153–169, 1999, as used by Jiménez et al. |
| Cavity proportions behind the neck | For flat, short cavities a 1D radial-propagation model applies. Cavity dimensions alone can lower the resonance considerably below the classical value (cavity length/diameter tested 0.32–23.9). Ingard's end correction matches multidimensional results for cavity length/diameter above about 0.5 | Selamet, Radavich, Dickey, Novak, Circular concentric Helmholtz resonators, JASA 101(1):41–51, 1997; Selamet et al., [SAE 940612](https://saemobilus.sae.org/content/940612), 1994; Selamet, Radavich, [SAE 951263](https://saemobilus.sae.org/content/951263/), 1995 |
| Neck offset from the cavity axis | Offset changes the resonance; a corrected 1D model matches 3D results | Selamet, Ji, [Circular asymmetric Helmholtz resonators](https://www.scilit.net/publications/fdfee860ee5be65253b84988c695f854), JASA 107(5):2360, 2000 |
| Orifice shape and position | At fixed area and volume, orifice shape hardly matters; its position in the cavity does | Chanaud, Effects of geometry on the resonance frequency of Helmholtz resonators, JSV 178(3):337–348, 1994; Gadyl'shin, [Theor. Math. Phys. 93:1151](https://doi.org/10.1007/BF01016473), 1992 |
| Neck extended into the cavity (tube protruding inside the box) | Extension length and shape lower the resonance at constant cavity volume | Selamet, Lee, [Helmholtz resonator with extended neck](https://pure.jbnu.ac.kr/en/publications/helmholtz-resonator-with-extended-neck/), JASA 113(4):1975–1985, 2003 |
| End corrections vs cavity depth and duct shape | FEM-based analytic fits for the attached neck length, including the effect of resonator length (cavity depth) and of the duct the neck opens into | Komkin, Mironov, Yudin, [On the attached length of orifices](https://link.springer.com/article/10.1134/S1063771012050090), Acoust. Phys. 58:628–632, 2012; Komkin, Bykov, [Inertial attached neck length of Helmholtz resonators](https://doi.org/10.1134/S106377101603009X), Acoust. Phys. 62:269–279, 2016; Komkin, Mironov, Yudin, [Acoust. Phys. 60:142](https://link.springer.com/article/10.1134/S1063771014020109), 2014 |
| Several openings close together | Neighbouring holes share their near field; the end correction falls by the Fok function of the spacing ratio, and the interaction persists at high SPL | Ingard 1953; Fok 1941; [Experimental investigation of perforations interactions effects under high sound pressure levels](https://arxiv.org/abs/0907.4106), 2009 |
| Several necks on one cavity | Explicit resonance formula for resonators with multiple necks or leaks | Langfeldt, Hoppen, Gleine, [Resonance frequencies and sound absorption of Helmholtz resonators with multiple necks](https://doi.org/10.1016/j.apacoust.2018.10.021), Applied Acoustics, 2019 |
| Vent and driver radiating side by side | Mutual radiation impedance is decisive below the port resonance, but outside the useful band; no change to design methods needed | Jacobsen, [AES Journal, e-library 2640](https://secure.aes.org/forum/pubs/journal/?elib=2640) |
| Flow inside the box near the vent | CFD shows strong vortex formation inside an unlined box even at small volume velocities; placement of damping material changes it | Backman, AES 140th Conv., paper 9541, 2016 |

The step formula has a practical consequence: in a slim box, a large vent's inner end correction is smaller than the free-space 0.61a that a fixed k = 0.732 assumes. For example, a Ø90 mm vent flush with the end of an 18 × 18 cm channel (a/b ≈ 0.44) gets about 0.35a instead of 0.82a (computed here).

For a free tube end facing a large panel at distance h ≫ a, the panel's image source gives Δδ ≈ a²/(8h) (the large-gap limit; the full solution in Computed checks is 17 % higher at 1.5 D and more at smaller gaps). At h = 3a (1.5 diameters) that is about 0.04a (0.049a computed), about 0.5 % of Fb for typical vents. Extrapolating the pad fit above to an infinite disk with a thin rim gives about 0.18a at the same gap, so the published fit should not be stretched beyond pad geometries. Measured data for gaps of 1–3 diameters is still missing; the computed values cover tuning, not losses.

## Flow losses and amplitude effects

At high level the dominant extra loss is flow separation at the vent ends: a jet forms on outflow and its vortices carry energy away. The onset is set by the particle excursion relative to the edge radius or the vent diameter, not by velocity alone; the resistance then grows roughly in proportion to velocity, while the effective length changes much less.

**Onset criteria (all in terms of excursion ξ = v/ω)**

| Criterion | Value | Source |
| --- | --- | --- |
| Severe vortex shedding at a rounded vent end | Indicated by a Strouhal number built on the edge radius of curvature, i.e. edge radius over excursion; separation follows displacement more than velocity | Roozen et al. 1998 (loudspeaker section) |
| Jet formation, round orifice | 1/Sr = Re/S² > 0.16, which for a sinusoid means a stroke L₀ = 2ξ greater than about half the diameter (ξ above about a quarter) | Holman, Utturkar, Mittal, Smith, Cattafesta, [Formation criterion for synthetic jets](https://engineering.jhu.edu/fsag/wp-content/uploads/2014/06/AIAA43102005.pdf), AIAA J. 43(10), 2005 |
| Jet formation, 2D slot | 1/Sr > about 1, i.e. a stroke 2ξ greater than about π × slot width (ξ above about 1.6 × width) | Holman et al. 2005 |
| Vortex shedding in a tapered section | None below ξ/D ≈ 0.5; separation once (ξ/D) · taper angle > 0.7 | Oosterhuis et al. 2015 (profile section) |
| Nonlinear loss onset at a tube end (a = 8 mm, ka ≈ 0.06) | Sharp edge below 0.5 m/s; edge radius 1 mm (0.125a) about 7 m/s; edge radius 4 mm (0.5a) about 10 m/s. Smaller radii also give a steeper rise with velocity | Atig, Dalmont, Gilbert 2004 |
| Chamfered Helmholtz neck (12 mm hole, 9 mm plate, 1 mm × 45° chamfer both sides) | Nonlinear onset moved up by 10.6 ± 3.2 dB of incident SPL | Jun, Plasek, Rychtarikova, Fisarova, Glorieux, [Increasing Helmholtz resonator stability against non-linear resistance increments using chamfers](https://dael.euracoustics.org/confs/fa2025/data/articles/000464.pdf), Forum Acusticum 2025 |
| Turbulent wall layer in oscillating pipe flow | Stokes-layer Reynolds number Rδ = ûδ/ν with δ = √(2ν/ω): transition during deceleration for 500 < Rδ < 854; turbulence stays within a few δ of the wall; Merkli and Thomann found about 400 | Hino, Sawamoto, Takasu, [JFM 75(2):193–207](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/S0022112076000177), 1976; Eckmann, Grotberg, [JFM 222:329–350](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/experiments-on-transition-to-turbulence-in-oscillatory-pipe-flow/58FF468511454CA734C84933403C0569), 1991; [Akhavan, Kamm, Shapiro, JFM 1991](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/an-investigation-of-transition-to-turbulence-in-bounded-oscillatory-stokes-flows-part-1-experiments/A89C183879D07C811B54A83B4E3FC4A9); [Merkli, Thomann, JFM 1975](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/S0022112075001826) |

For scale (computed here): at 30 Hz, δ ≈ 0.4 mm, so Rδ ≈ 450 at 17 m/s and about 1060 at 40 m/s. The common 17 m/s noise threshold thus sits where the wall layer itself turns turbulent at Fb ≈ 30 Hz, which raises wall friction above the laminar value. Since Rδ scales with v/√f, the same velocity is less critical at higher tuning.

**Loss models**

| Model | Form | Source |
| --- | --- | --- |
| Orifice in a plate | In the square-law region the resistance dominates and is proportional to velocity amplitude; inflow is irrotational, outflow a jet | Ingard, Ising, [Acoustic nonlinearity of an orifice](https://doi.org/10.1121/1.1910576), JASA 42(1):6–17, 1967 |
| Open tube end, quasi-steady (low Strouhal) | Znl/Zc = (2cd/3π) · v/c, with cd = 2 for a thin, sharp, unflanged end (0.42 v/c) | [Peters et al. 1993](https://resolve.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/damping-and-reflection-coefficient-measurements-for-an-open-pipe-at-low-mach-and-low-helmholtz-numbers/176F64F8EDC5D7B2E8C2777D6FAA6FE2), as used by Atig et al. 2004 |
| Open tube end, high Strouhal | Znl/Zc = β · (v/c) · St^(1/3), β = 0.6–1.0 (Disselhorst, van Wijngaarden) or 0.2 (Peters, Hirschberg); 2D theory underestimates measured absorption by about 2.5× | Disselhorst, van Wijngaarden, [Flow in the exit of open pipes during acoustic resonance](https://resolve.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/flow-in-the-exit-of-open-pipes-during-acoustic-resonance/DFE17EA8AFFD84575BDA97D27F0BC282), JFM 99:293–319, 1980; Peters, Hirschberg, [Acoustically induced periodic vortex shedding at sharp edged open channel ends](https://research.tue.nl/en/publications/acoustically-induced-periodic-vortex-shedding-at-sharp-edged-open/), JSV 161(2):281–299, 1993 |
| Side hole in a tube | Series resistance rises as K · Zc · vRMS/c, K = 0.5 for a sharp hole drilled in PVC; K falls with edge rounding | Dalmont, Nederveen, Dubos, Ollivier, Méserette, te Sligte, Experimental determination of the equivalent circuit of an open side hole: linear and non linear behaviour, Acta Acustica 88, 2002 |
| Jet regimes at a tube end | Two regimes: vortex ring attached to the tube (low velocity) or detached (high velocity), with different loss behaviour; PIV and lattice-Boltzmann | Buick, Atig, Skulina, Campbell, Dalmont, Gilbert, [Investigation of non-linear acoustic losses at the open end of a tube](https://core.ac.uk/download/29579282.pdf), JASA 129(3):1261–1272, 2011 |
| Oscillating flow at a sudden area change | Losses depend on stroke length over channel width, edge radius over width and acoustic Reynolds number; oscillatory losses come out smaller than steady-flow minor-loss values | Smith, Swift, [Power dissipation and time-averaged pressure in oscillating flow through a sudden area change](https://doi.org/10.1121/1.1564022), JASA 113(5):2455–2463, 2003 |
| Edge profile of small holes (micro-perforates) | A 45° chamfer changed resistance by up to 30 % and reactance by up to 18 %; edge geometry and hole size over Stokes-layer thickness matter more than plate thickness for the end corrections | Temiz, Lopez Arteaga, Hirschberg, [Euronoise 2015](https://www.conforg.fr/euronoise2015/proceedings/data/articles/000579.pdf); Temiz et al., [JASA 138(6), 2015](https://doi.org/10.1121/1.4937748); Temiz et al., JSV 366:418–428, 2016 |
| Tone holes, chamfered inner edge (undercutting) | Undercutting strongly reduces the nonlinear resistance end correction at high shear numbers, fairly independently of chamfer size | Non-linear behaviour of tone holes in musical instruments: an experimental study, [CFA 2016](https://research.tue.nl/en/publications/non-linear-behaviour-of-tone-holes-in-musical-instruments-an-expe/), TU Eindhoven |

**Effective length at high amplitude**

Most measurements show the inertance changing far less than the resistance. Atig et al. found the end correction essentially constant for a 0.5a edge radius, slightly falling for smaller radii, and rising for a sharp edge above 10 m/s. Bezzola et al. 2020 measured vent mass constant with drive level, Klippel reports Fb almost amplitude-independent, while Button et al. 2018 extract a level-dependent mass. With a jet (mean outflow), Peters et al. measured the end correction falling from 0.61a to 0.19a at low Strouhal number, close to Rienstra's 0.26a; tone holes show a negative reactance contribution once Sr < 1 ([CFA 2016](https://research.tue.nl/en/publications/non-linear-behaviour-of-tone-holes-in-musical-instruments-an-expe/)). Komkin, Bykov and Mironov fit the orifice attached length against in-hole velocity ([Acoust. Phys. 64:287–292](https://doi.org/10.1134/S1063771018020100), 2018), and Jensen, Turnbull and Brambley derive a weakly nonlinear end correction ([arXiv 2509.21615](https://arxiv.org/abs/2509.21615), 2025).

**A usable compression estimate (derived here from the quasi-steady model)**

With two sharp ends each adding (2cd/3π)ρv, the vent's flow-loss quality factor is about Qnl ≈ ωLeff / (0.85 v). For VituixCAD's default vent (Leff = 222 mm) at 30 Hz this gives Qnl ≈ 50/v: about 10 at 5 m/s and 3 at 17 m/s. Rounded or flared ends lower cd and push the onset up, but no paper found gives cd as a function of flare radius for vent-sized pipes.

## Measurement and simulation methods

The studies above rely on a small set of methods; the cheapest reliable route to vent parameters is a level-stepped impedance fit, and the cheapest route to flare shape is a linear FEM solve.

| Method | What it yields | Used in |
| --- | --- | --- |
| Voice-coil impedance fit of the vented box | Fb, vent mass and the loss elements (QA, QL, QP); repeated at rising drive level it gives level-dependent vent mass and resistance | Small 1973 Part IV; Lazar, Kubota 2019; Button et al. 2018; Bezzola, Kubota, Devantier 2020; Klippel LSI |
| Impedance tube, two-microphone method | Orifice or vent-end impedance (resistance and end correction) against velocity | Atig et al. 2004; Komkin, Bykov, Mironov 2018; Jun et al. 2025 |
| Hot-wire anemometry plus microphones | Vent velocity, compression and output against drive | Salvatti, Devantier, Button 2002; Hari, Michael c. 2024 |
| Port-noise metrics | Energy near the first pipe resonance relative to the total (Bezzola 2019); non-harmonic residual after a Vold–Kalman filter removes the first 12 harmonics, high-passed above 4 kHz | Bezzola, Devantier, McMullin 2019; Berghold, [Investigation of air noise in micro-loudspeaker systems](https://phaidra.kug.ac.at/api/object/o:126936/download), MSc thesis, IEM Graz, 2022 |
| Flow visualisation (schlieren, PIV) | Vortex rings, jet regimes, separation points | Disselhorst, van Wijngaarden 1980; Smith, Swift 2003; Buick et al. 2011 |
| Linear FEM/BEM (Helmholtz equation) | Effective length of any profile, finite baffles, folds, obstructions; flare optimisation by flattening the exit velocity profile | Dalmont et al. 2001 (finite differences); Selamet et al. 2001; Bezzola 2018; De Bie et al. 2025 |
| 1D chained waveguide elements | Fast tuning of tapered, curved and stepped vents; within 1–3 % of measured resonances | Goates et al. 2019; Nederveen 2011 |
| Compressible CFD with moving mesh | Vortex shedding, noise sources and compression; costly and in one case 35 dB off in absolute level | Rapoport, Devantier 2004; Backman 2016–2017; Garcia-Alcaide et al. 2017 (OpenFOAM, k-ω SST) |
| Lattice Boltzmann | Vortex dynamics at tube ends | Buick et al. 2011 |

For checking a built box, the vent tuning can be read from the impedance minimum between the two peaks, and level-stepped sweeps show compression directly.

## Books and formula collections

| Book | Why it is useful here |
| --- | --- |
| Mechel (ed.), *Formulas of Acoustics*, Springer | End corrections for rectangular ducts and orifices, duct steps and many other terminations in one place |
| Beranek, Mellow, [*Acoustics: Sound Fields, Transducers and Vibration*](https://shop.elsevier.com/books/acoustics-sound-fields-transducers-and-vibration/beranek/978-0-12-815227-0), 2nd ed., Academic Press, 2019 | Vented-box theory including port dimensions, radiation impedances, bends and cross-sectional shapes in horns |
| Chaigne, Kergomard, [*Acoustics of Musical Instruments*](https://link.springer.com/9781493936779), Springer, 2016 | Radiation impedance, discontinuities, cones and length corrections, written by the authors of several papers above |
| Nederveen, *Acoustical Aspects of Woodwind Instruments*, rev. ed., Northern Illinois Univ. Press, 1998 | Flanges, diameter jumps, toroidal bends and side-hole corrections as length corrections |
| Rienstra, Hirschberg, [*An Introduction to Acoustics*](https://www.win.tue.nl/~sjoerdr/papers/boek.pdf), TU Eindhoven lecture notes, rev. 2021 (free) | Helmholtz resonators including nonlinear losses, vortex sound, open-end behaviour with flow |
| Rostafinski, [*Monograph on Propagation of Sound Waves in Curved Ducts*](https://ntrs.nasa.gov/api/citations/19910006535/downloads/19910006535.pdf), NASA, 1991 (free) | Hard-walled and lined bends, rounded corners, bends with turning vanes |
| Idelchik, *Handbook of Hydraulic Resistance* | Steady-flow loss coefficients for inlets with rounded edges, bellmouths and diffusers; Smith and Swift measured oscillating-flow losses below steady values at a sudden area change, and King found diffuser losses either side of them |

## Computed checks: end gap, box walls and bends

The enc\_gen rules (Vent back min 1.5 D\_h, ideal 3 D\_h, fixed k = 0.732) were checked by solving the low-frequency airflow around the vent numerically. Everything in this section is *computed here*; the method and its verification against published results are in the next section. The numbers cover tuning (effective length) only. Losses were not computed: the loss notes below come from measured steady-flow handbook data, with their limits stated. h = gap from the vent opening to the wall it faces. For scale, a change ΔL in effective length shifts tuning by ΔFb/Fb ≈ −ΔL / (2 L\_eff). The example vent is VituixCAD's default, Ø90.3 × 156 mm, L\_eff ≈ 4.89a ≈ 221 mm.

**Vent end facing a wall.** A round, thin-walled vent end facing a large flat wall, no other walls nearby:

| Gap h/D | Added end correction (× a) | Image estimate a²/(8h) | Pad fit stretched to a large wall | Fb shift, example vent | Mean gap velocity ÷ vent velocity |
| --- | --- | --- | --- | --- | --- |
| 0.125 | 0.61 | 0.50 | 0.50 | −5.7 % | 2.0 |
| 0.25 | 0.34 | 0.25 | 0.38 | −3.3 % | 1.0 |
| 0.5 | 0.17 | 0.13 | 0.29 | −1.7 % | 0.5 |
| 0.75 | 0.11 | 0.083 | 0.24 | −1.1 % | 0.33 |
| 1 | 0.077 | 0.063 | 0.22 | −0.8 % | 0.25 |
| 1.5 | 0.049 | 0.042 | 0.18 | −0.5 % | 0.17 |
| 2 | 0.035 | 0.031 | 0.16 | −0.4 % | 0.13 |
| 3 | 0.023 | 0.021 | 0.14 | −0.2 % | 0.08 |

The image estimate has the right trend at large gaps (17 % low at 1.5 D, 6 % low at 4 D) but runs about a quarter low within 0.5 D. The woodwind pad fit is close at 0.125–0.25 D but four times too high at 1.5 D. A thicker vent wall (t = 0.11a, as in a 110 mm drain pipe) adds 5–25 % more at the same gap, most at the smallest gaps. The extra laminar wall friction from the facing wall equals about 0.3a of vent length at 0.25 D and under 0.01a at 1.5 D, which is negligible.

**Whole box: gap, box width and box air together.** In a real box the back wall, the side walls and the moving box air all act at once. A round box with the vent on its axis was solved whole: the box air is compressed uniformly and the vent radiates through a large front baffle. The table gives the Fb shift for the example vent against the lumped model with free-space end corrections (outer 0.8216a; inner 0.6133a for a protruding tube, 0.8216a for a flush opening). Positive means the box tunes higher than the lumped model predicts.

| Gap h/D | Protruding tube, box Ø3D | Protruding, Ø6D | Protruding, Ø10D | Flush opening, box Ø3D | Flush, Ø6D | Flush, Ø10D |
| --- | --- | --- | --- | --- | --- | --- |
| 0.125 | – | – | – | −3.9 % | −13.4 % | −19.1 % |
| 0.25 | −1.3 % | −1.9 % | −2.5 % | +0.7 % | −5.2 % | −9.1 % |
| 0.5 | +0.3 % | −0.3 % | −0.8 % | +2.7 % | −0.6 % | −2.9 % |
| 1 | +1.0 % | +0.5 % | +0.1 % | +2.9 % | +1.2 % | 0.0 % |
| 2 | +1.1 % | +0.7 % | +0.4 % | +2.1 % | +1.4 % | +0.8 % |

Two effects compete. The back wall adds mass. Walls that surround the inner end on all sides, as in a narrow box section, take some away: they stop the air beyond the opening from spreading out, which shrinks the end correction, as the step formula predicts. The air inside that narrow section has mass of its own and adds part of it back; the table includes both. A single panel on one side, with open space elsewhere, works the other way and adds mass (see Side panel below). A flush opening (a vent cut through a thick panel) facing a wall is far more sensitive than a protruding tube, because the air must reach it through a thin radial gap between two panels, and a wider box makes that gap longer. A protruding tube also draws air from behind its lip, so it stays within about 2.5 %.

With the box air's mass left out, a protruding thin tube inside a round channel of radius B has an inner end correction of 0.55a at a/B = 0.1, 0.48a at 0.2, 0.41a at 0.3, 0.33a at 0.4, 0.26a at 0.5 and 0.19a at 0.6, once it protrudes 2a or more. Flush values match the Kergomard–Garcia step formula.

**Long boxes with the vent at one end.** Box air that has to travel along the box to reach the vent adds its own mass. A box 3D wide and 10D long, vent at one end, tunes 2.2 % lower than the lumped model; at 20D long, 8.4 % lower. The plane-flow estimate L\_box ≈ L\_b · S / (3 S\_box) overstates this by about 60 % in the second case (1.48a against 0.93a computed). This assumes the box is still short against a quarter wavelength, which holds only roughly for a 20D (1.8 m) box at 30 Hz.

**Side panel beside the vent end (estimate only).** For one flat panel parallel to the vent axis at distance d from the axis, the image estimate gives Δδ ≈ a²/(8d): 0.125a when the vent touches the panel (d = a), about −1.3 % Fb for the example vent. This was not solved, because it needs a 3D model. The facing-wall results suggest the estimate runs about a quarter low when the panel is within one radius of the opening.

**90° bends.** Round vent, bend radius r measured to the centreline, effective length compared with the centreline length:

| Bend | Effective length minus centreline length | Steady-flow loss coefficient ζ |
| --- | --- | --- |
| Mitre (sharp corner) | −0.38 D (±0.02) | about 1.1–1.3 (Idelchik; value not re-checked here) |
| r/D = 0.5 | −0.14 D (±0.01) | 0.71 |
| r/D = 0.75 | −0.08 D (±0.01) | 0.33 |
| r/D = 1 | −0.05 D (±0.01) | 0.22 |
| r/D = 1.5 | −0.01 D (±0.03) | 0.15 |
| r/D = 2 | 0.00 D (±0.03) | 0.13 |

Smooth-bend ζ values are from [ASHRAE fitting 3-1](https://xp20.ashrae.org/SupplementalFiles/PHVAC9/Fitting_Loss_Coefficients.pdf) (Locklin; Idelchik Diagram 6-1), for high Reynolds numbers; ASHRAE multiplies them by about 1.1 near Re = 6×10⁴, a typical vent value. Measured along the centreline, a smooth bend of r/D ≥ 1.5 needs no tuning correction, while tighter bends and mitres shorten the path. For a vent with L\_eff = 5 D, a mitre raises Fb by about 3.8 % and an r/D = 1 bend by about 0.5 %.

**Losses (measured steady-flow data, not computed).** Steady-flow loss coefficients (pressure drop = ζ · ½ρv²) are the upper end for vent flow. They hold once the air excursion is well beyond the vent diameter, which is the severe-compression regime; at smaller excursions losses are lower (see Flow losses above). On that basis:

- A sharp straight vent loses about ζ ≈ 1.5 per half cycle (inlet about 0.5, exit jet about 1.0), and up to about 2 with a thin protruding inner end.
- A mitre bend adds about 1.2, roughly 60–80 % more nonlinear vent resistance. An r/D = 1 bend adds 0.22 (about 15 %), and r/D = 2 adds 0.13.
- A wall in front of an inlet raises its loss only below about h = 0.8–1.0 D (Idelchik, Handbook of Hydraulic Resistance, ch. 3). At 1.5 D the mean velocity in the gap is 1/6 of the vent velocity, so the gap is no choke; it reaches vent velocity at h = D/4.
- Not covered: noise from the jet striking the wall once excursion exceeds the gap, and the skewed velocity profile a bend leaves at the vent exit. Bezzola et al. 2020 measured faster resistance growth with bends.

**What this means for the rules.**

- Vent back (min) 1.5 D\_h is supported for round protruding vents: under 1 % tuning error, and above the handbook's 0.8–1.0 D loss threshold.
- Flush openings facing a wall are more sensitive below 1 D: −3 % at 0.5 D and −5 to −9 % at 0.25 D in boxes 6–10 D wide. A minimum of 1 D for these, or a modelled correction, would be safer.
- Vent back (ideal) 3 D\_h gains under 0.5 % in tuning over 1.5 D. Any case for it rests on noise and jet impingement, for which no data was found.
- Slim boxes tune 1–3 % higher (side walls) and long boxes with the vent at one end 2–8 % lower (box air mass); a fixed k = 0.732 misses both.
- Bent vents: use the centreline length plus the bend correction above, and add the bend's ζ to any loss model.

## Method and verification of the computed checks

**Model.** At bass frequencies the vent and the air near it are much smaller than the wavelength (ka ≈ 0.04 for a Ø90 mm vent at 50 Hz). The air there moves as an incompressible, frictionless fluid, and its velocity potential obeys Laplace's equation. The effective length is the potential difference needed to drive a unit volume flow, times the vent area: L\_eff = S Δφ / Q. End corrections have been derived this way since Rayleigh (Levine and Schwinger; Norris and Sheng), so it gives exactly the quantity the box model needs. For a whole box, the box air gets a uniform volume source (its compression), the flow leaves through the vent into a half-space in front of a large baffle, and L\_eff = S × (volume-mean potential in the box) / Q. That one number includes both end corrections, every wall near the openings and the kinetic energy of the box air.

**Numerics.** Round vents on the axis of a round box or facing a wall were solved as axisymmetric problems. A finite-volume solver ran on a grid stretched from fine cells at the vent edges to coarse cells far away, with a direct sparse solve. Each case ran at two edge-cell sizes (0.01a and 0.005a), and the results were Richardson-extrapolated. The open far field (radius 60a) uses the exact point-source potential, with image sources for walls, so cutting the domain short adds no error. The 90° bends were solved in 3D on a voxel grid of half the tube (using the symmetry plane), with straight legs of 1.5 D on each side, at 24–48 cells per diameter. The voxel staircase scatters those results by ±0.01–0.03 D, so each is the mean of the three finest grids, with that spread given. The scripts are Python/SciPy, kept with this session's work and not in the repo.

**Verification.**

| Case | Published value | Computed here |
| --- | --- | --- |
| Thin-walled free end | 0.6133a (Levine, Schwinger 1948, exact) | 0.6133a |
| End in an infinite baffle | 0.8216a (Norris, Sheng 1989) | 0.8222a (+0.07 %) |
| Thick wall, a/b = 0.5–0.95 | Dalmont et al. 2001 fit | within −0.3 to +0.6 % |
| Flush step into a coaxial tube, a/b = 0.1–0.7 | Kergomard, Garcia 1987 | within 0.3 % |
| Sharp 90° mitre bend | 0.36–0.39 D shortening (Coltman 2006; Dequand et al. 2003) | 0.38 D ± 0.02 |
| Wall facing the end, large gap | a²/(8h), image-source limit | 17 % above at 1.5 D, 6 % above at 4 D, closing in |
| Grid check, whole-box cases | largest cell 1.0a against 0.5a | same to four decimals |

**How far to trust the numbers.**

- Effective lengths for the idealised geometries: high confidence. The same solver reproduces four independent published results within 0.6 %, and grid refinement moves the answers by less than 0.01a. Bends: ±0.03 D.
- Transfer to real boxes: moderate. Real boxes are rectangular and vents sit off-centre, and a round box of equal width is an approximation not tested here. Box filling, bracing and the driver were left out. The trends and signs should hold; treat single box values as roughly ±1 % in Fb (a judgement, not a tested figure).
- Losses: the steady-flow coefficients are well measured, but for vent flow they are only an upper bound, valid at large excursion. No losses were computed.
- Not covered: vent noise, a jet striking the wall, and compression in dB. These need measurement, or transient CFD (LES) checked against a measured vent; such CFD is costly and itself uncertain about when separation starts.

**Assumptions.** Vent and box much smaller than a quarter wavelength; rigid walls; inviscid air, apart from the separate wall-friction estimate; no flow separation, so small excursions only; thin vent walls unless stated; round vents and round boxes.

## Gaps and notes for the enclosure generator

The literature supports per-end corrections chosen by termination type instead of one fixed k, an aspect-ratio and box-section term for rectangular vents, and velocity limits that depend on edge radius and frequency. These notes map that onto the app's current vent model (docs/VENT\_REQUIREMENTS.md); the numbers are computed here from the cited formulas.

1. **End corrections per end.** VituixCAD's default k = 0.732 × D is 0.85a + 0.61a. The exact flanged value 0.8216a gives 0.717 × D, 2 % less. A drain-pipe inner end has a thick rim: Dalmont's formula gives 0.636a for Ø110 × 2.7 mm instead of 0.613a.
2. **Box section around the inner end.** When the vent is large against the box cross-section, the step formula lowers the inner correction: 0.55a at a/b = 0.25 and 0.30a at a/b = 0.5 (flush case). Slim towers with big vents will tune higher than k = 0.732 predicts. The box air's own mass partly offsets this: whole-box solutions give +0.5 to +3 % in boxes 3–6 D wide at gaps of 1 D or more, and long boxes with the vent at one end tune 2–8 % lower (Computed checks).
3. **Rectangles and slots.** Free-standing flat openings have less end correction than the equal-area circle (×0.88 at 4:1, ×0.74 at 10:1). Panels continuing past the opening act as mirrors, so a slot against one panel behaves like a 2h × W opening, and a full-width slot opens into a 2D channel whose correction grows with the logarithm of box height over slot height. This matches the app's note that slots against panels tune lower.
4. **End gap.** The full solution gives 0.049a extra at 1.5 diameters, about 0.5 % in Fb, for a protruding round vent, which supports the current Vent back (min) of 1.5 D\_h. Flush openings are more sensitive: −3 % at 0.5 D and −5 to −9 % at 0.25 D in boxes 6–10 D wide (Computed checks). The woodwind pad fit, stretched to a large panel, overestimates at large gaps.
5. **Flared vents.** Tuning is fixed mainly by length, throat area and the air volume inside (Mercier et al.). In practice: take the throat-based tube plus the flares, counting each flare at roughly 0.4–0.5 of its axial length (Selamet's r = 4a bellmouth; the half-flare-radius rule), and expect plane-wave models to run low for fast flares (Nederveen).
6. **Velocity limits depend on excursion.** Separation follows excursion ξ = v/(2πf) relative to edge radius and diameter. At 17 m/s, ξ is 90 mm at 30 Hz but 135 mm at 20 Hz, so a fixed velocity limit is less strict at low tuning than it looks. A limit of the form ξ < c × D (jet formation near c = 0.25 for round, sharp ends, as the stroke is 2ξ) or ξ < c' × edge radius would track the physics better. The in-band weighting already moves in this direction.
7. **Compression.** A velocity-dependent vent loss, Qnl ≈ ωLeff / (2 · (2cd/3π) · v) with cd ≈ 2 for sharp ends, gives Qnl ≈ 3 at 17 m/s for VituixCAD's default vent at 30 Hz. Flares and roundovers reduce cd; no published cd-versus-flare curve exists for vent-sized pipes.
8. **Bends and folds.** A sharp 90° mitre shortens the acoustic path by about 0.36–0.39 × D (0.38 D computed); measured on the centreline, smooth bends shorten it by 0.14 D at r/D = 0.5, 0.05 D at r/D = 1 and nothing measurable from r/D = 1.5, and bends raise the growth of vent resistance with level (Bezzola et al. 2020). Steady-flow data put a mitre at ζ ≈ 1.2 and an r/D = 1 bend at 0.22, against about 1.5 for the two ends of a sharp vent.
9. **Friction.** A slot's wall friction scales with perimeter: about 1.4× a round vent of equal area at 4:1 and 2× at 10:1. The wall layer turns turbulent near Rδ ≈ 500, about 17–20 m/s at 30 Hz.

**Gaps found in the literature**

- No measurements of a vent end facing a driver magnet, or a large panel at gaps of 1–3 diameters. The computed checks cover the tuning shift for a flat panel, but not losses, noise or a magnet's shape.
- No nonlinear-loss coefficient as a function of flare or edge radius for loudspeaker-sized vents; edge-radius data come from 16 mm tubes, 12 mm necks and micro-perforates.
- Slot vents formed by box panels: only forum rules of thumb, no validated end-correction or loss data.
- Folded vents: the only fitted fold correction covers widths up to 6 mm.
- The link between objective port-noise metrics and audibility is still debated (Rapoport and Devantier; Bezzola et al.).
