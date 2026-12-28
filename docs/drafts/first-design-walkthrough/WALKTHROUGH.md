# First design walkthrough

Status: draft (2026-12-12). Tested once on the dev server, with a round trip through VituixCAD.

This walkthrough goes from a blank enclosure to a saved design. It uses a real example: a 2-way 7″ bass reflex
with a Scan-Speak 18W/8531G00 woofer and an R2904/700000 tweeter. It then shows how to change the net volume of a
finished design.

## What you need

Everything for the example is in this folder:

| File | What it is |
|---|---|
| [Scan-Speak 18W-8531G00 Bass reflex.vxe](<Scan-Speak 18W-8531G00 Bass reflex.vxe>) | VituixCAD enclosure file: Bass reflex, 32.6 L, one 22 cm² vent, 172 mm long, Fb 30.2 Hz, 30 W input |
| [Scan-Speak 18W-8531G00 Bass reflex.txt](<Scan-Speak 18W-8531G00 Bass reflex.txt>) | VituixCAD's Info panel for that file (f3, VmaxR and so on) |
| [05 2-way 7in - Scan-Speak 18W-8531G00 + R2904.driver.json](<05 2-way 7in - Scan-Speak 18W-8531G00 + R2904.driver.json>) | Driver file with the outlines of both drivers |
| [Scan-Speak 18W-8531G00 Bass reflex 40 L.vxe](<Scan-Speak 18W-8531G00 Bass reflex 40 L.vxe>) | The same enclosure after the change in [Changing the net volume](#changing-the-net-volume): 40 L, Fb locked, vent 133 mm. For checking your result |

You also need:

- **The app on the dev server:** Node.js 22 or newer, then `npm install` once and `npm run dev`. The app runs at
  http://localhost:5173.
- **Chrome or Edge.** Other browsers can't follow a .vxe file when VituixCAD saves it again.
- **VituixCAD**, to check the result and to change the enclosure. Its driver database,
  `C:\Users\Public\Documents\VituixCAD\Enclosure\VituixCAD_Drivers.txt`, comes with VituixCAD and must contain the
  Scan-Speak 18W/8531G00.

**Copy the .vxe to a folder of your own first**, for example your VituixCAD projects folder. The app follows the file
where you picked it, and VituixCAD saves over it, so working on the copy here would change this example.

The values below that don't come from the files (panel thickness, margins, constraints) are only examples. Use your own.

## The screen

- **Left column:** your inputs, in the Drivers, Enclosure and Rules cards.
- **Middle column:** the Constraints and Free parameters cards, where you pick a design.
- **Right column:** the selected design, and your saved designs.

## 1. Start from a blank enclosure

In the header, click **Initialize** and confirm. You now have no drivers, the type is Closed, and almost every value
is 0, including panel thickness and every margin. Saved designs are kept.

## 2. Add the drivers

1. In the **Drivers** card, open **Import from datasheet → Open driver file…** and pick the driver file. Both drivers
   are added. The notes under them list what had to be assumed when reading the datasheets.
2. The first driver in the list goes at the top of the baffle. The file lists the woofer first, so click **↑** on the
   R2904 to put the tweeter on top.
3. To check an outline, click **▸** next to a driver. The diagram highlights each field as you hover over it.

## 3. Base the enclosure on the .vxe

1. In the **Enclosure** card, click **Choose .vxe…** and pick your copy of the .vxe. **link .vxe** turns on, and the
   type, net volume and vent fields disappear: they now come from the file.
2. Open **▸ details** under it to see what the file sets: *Bass reflex, 32.6 L, 1 vent of 22 cm², 172.4 mm,
   end correction 0.732, Fb 30.2 Hz, 13.19 V* (the file's 30 W input).
   - The info text says Vb = 34.3 l. That's expected: VituixCAD shows a volume scaled up for absorption. The app uses
     the 32.6 L entered in the file.
   - If a yellow line says "no driver like …", the woofer is missing from the Drivers card.
3. Fill in what Initialize set to 0:
   - **Material → Panel thickness:** e.g. 18 mm. This one is required. **Baffle thickness** is optional (empty means
     the same as the panels).
   - **Bracing allowance:** e.g. 5 % of net.
   - **Baffle layout:** top and bottom margin, flange gap, side margin and driver side, e.g. 20 / 20 / 10 / 15 / 10 mm.
   - **Driver position:** top, centre or auto. With auto, the drivers' height becomes a free parameter you set later.
4. **Vent:** keep 1 vent; 2 or auto makes the search take a few seconds per change. Choose **Location** and
   **Shape** (round or rectangular).

## 4. Vent sizing

This tells the app how fast the air in the vent moves, so it can offer other vent sizes with the same tuning (Fb).

1. Click **Choose VituixCAD_Drivers.txt…** and pick VituixCAD's driver database (path above).
2. **VmaxR** then becomes a read-out. It should be close to the info text's **27.5 m/s @ 23.1 Hz**, at the file's
   30 W input.
3. Open **▸ details** under Vent: **In band** gives a lower velocity than the peak. That's because 23.1 Hz is
   below f3 (36.2 Hz), and by default the app counts velocity below f3 less (Rules: Vent velocity in band). The
   in-band velocity is the one that sizes the vent.
4. If the driver database doesn't load, type **27.5** into VmaxR yourself. That's what the info text is for.
5. Set **Vent size (Fb locked)** to **free**. **▸ details** now also shows the range of sizes with the same Fb, from
   40 m/s down to 17.2 m/s.

You can leave the **Rules** card alone; each rule's tooltip explains its default.

## 5. Pin down the dimensions

1. Under **Constraints**, set what you've already decided. For example:
   - **Width:** minimize
   - **Depth:** = 300 mm
   - **+ add constraint → Tweeter height = 950**, or **Inner ratio** closest to 1 : 1.26 : 1.59. A new constraint
     starts switched off: set it up, then tick its checkbox.

   Each row shows the automatic minimum (`≥ … mm`) and the reason for it. Minimize and maximize apply in list order.
2. If you see **Nothing fits**, the list under it says which input to relax.
3. **Free parameters** lists every choice that's still open, and what fixes the others ("fixed: …",
   "from the volume").
   - Each free dimension, the driver position and the vent size gets a slider or buttons. Moving one selects another
     design that fits.
   - Under the Vent size slider you'll see the air velocity (*in band* or *peak*: which one sizes the vent) and the
     vent resonance (f₁) as hints.
   - A round vent is always a standard drain pipe: one button per pipe instead of the slider.
   - Keep going until it reads **✓ fully constrained**, or until you like what the sliders show.

## 6. Check the design

In the right column:

- You need **✓ everything fits**; otherwise a red list shows what's broken.
- The **Vent** table shows what to build (section, area, length, front or rear). When the vent differs from the file,
  **Equivalents in VituixCAD** below it says what to enter there for the same Fb.
- To double-check in VituixCAD, enter that vent and save. The app re-reads the file within a few seconds.
- **Volume** shows the breakdown from net to gross. Below it are the front view and side section of the box.

## 7. Save

1. Type a name and click **Save design**. It's only enabled when everything fits. The saved design keeps its values
   and is no longer linked, so later .vxe changes don't affect it.
2. Try a few versions (other constraints, other vent sizes) and save each one. Tick two or more under
   **Saved designs** to compare them. **Load** opens a saved design read-only; **Edit a copy** makes it editable.
3. Click **Export JSON** as a backup. Everything else lives only in the browser's storage.

If the browser has been restarted, the Enclosure card asks for a **Reconnect** before it reads the .vxe again.

## Changing the net volume

Example: from 32.6 L to 40 L. You don't need a new .vxe: change Vb in VituixCAD and save the same file. With
**link .vxe** on, the app reads the change within about 2 seconds.

### In VituixCAD, before saving

- **Decide what happens to Fb.** If you only change Vb and keep the vent, Fb drops. To keep about 30.2 Hz, lock Fb so
  VituixCAD recalculates the vent length (in the 40 L example file: 133 mm instead of 172 mm). The app copies
  whatever vent the file ends up with.
- **Keep the input at your intended maximum** (30 W here). The vent's air velocity is computed at that input.

### In the app

1. **If you're viewing a saved design:** click **Edit a copy**, then tick **link .vxe** again. Saved designs and their
   copies are standalone, so they don't follow the file.
2. **If you saved under a new file name:** click the file button (it shows the current .vxe name) and choose the new
   file. **Number of vents** then follows the new file once.
3. **VmaxR:** if you chose VituixCAD_Drivers.txt, it recalculates by itself. If you typed it in, the app now ignores it
   ("VmaxR is ignored: it was read for 32.6 L"). Type the new VmaxR from VituixCAD's info panel.
4. **Bracing allowance:** in **% of net** it grows with the volume by itself. In **L** it stays the same, so check it.
5. **Constraints:** the box is about 20 % bigger, so values you fixed with `=` (like Depth = 300) can push the extra
   size into width or height, or give **Nothing fits**. Recheck them.
6. **Free parameters:** your selection moves to the nearest design that fits. Set the sliders again until it reads
   **✓ fully constrained**, and pick the vent size again if Vent size is free.
7. **Design card:** check **✓ everything fits**, then enter the **Equivalents in VituixCAD** there to confirm again. Save it as
   a new design. The 32.6 L one stays as it was, so you can tick both to compare.
