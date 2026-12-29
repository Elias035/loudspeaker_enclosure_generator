# Loudspeaker Enclosure Generator

Finds box dimensions that fit your drivers, vents and net volume. Set the dimensions you have decided
on (e.g. minimize width, tweeter height 950 mm), pick among what is left with sliders, then save and
compare designs.

**Open the app:** https://elias035.github.io/loudspeaker_enclosure_generator/

Nothing to install: it runs in your browser.

## Using it

- **Browser:** Chrome or Edge recommended. Other browsers work, but they can't follow a VituixCAD
  file as it changes (see below).
- **Your data stays in your browser**, on your computer. Nothing is uploaded. Clearing the
  browser's site data deletes your designs, so use **Export JSON** now and then as a backup. **Import
  JSON** brings a backup back, or opens a project on another computer.
- **Examples:** **Open example…** in the top bar opens a ready-made project: a pipe vent with bends, a slot vent and
  others. It replaces the current inputs; saved designs stay.
- **Drivers:** add them by hand, or use *Import from datasheet*: give an AI the datasheet and the
  copied instructions, then open the file it writes.

### Designing from a VituixCAD enclosure

1. In VituixCAD's Enclosure tool, save the enclosure as a `.vxe` file. Keep it where it is.
2. In the app's Enclosure card, click **Choose .vxe…** and pick the file. **link .vxe** turns
   on, and the enclosure type, net volume and vent area, length, number and end correction now come
   from the file. Their fields are hidden. **Number of vents** follows the file when it is first
   chosen, then stays yours: 1, 2 or auto, each built with the same Fb as the file's vent. Two vents
   or auto make the search slow (a few seconds per change); the app warns about it.
3. Change the box in VituixCAD and save. Chrome and Edge pick the change up within a few seconds.
   After restarting the browser, click **Reconnect** once to allow reading the file again. Other
   browsers read the file once; click **Re-open** after saving.
4. Turn **link .vxe** off to edit those values by hand (standalone). Turn it on again to go
   back to the file.
5. Optional, for the vent: set VituixCAD's input to the intended maximum and save. Under **Vent**, click
   **Choose VituixCAD_Drivers.txt…** once and pick `C:\Users\Public\Documents\VituixCAD\Enclosure\VituixCAD_Drivers.txt`:
   the app then computes the vent's air velocity itself, and by default counts velocity below f3 less (Rules). For
   files it can't simulate (filters, passive parts, isobaric), copy **VmaxR** from VituixCAD's info panel instead.
   Set **Vent size: free**. Any vent with the same Fb
   from 40 m/s down to 17.2 m/s (Rules) can then be picked with the Vent size slider, which shows the air
   velocity and vent resonance as hints; the Design card says what to enter in VituixCAD. See [docs/VENT_REQUIREMENTS.md](docs/VENT_REQUIREMENTS.md).
6. In the **Constraints** card, set constraints for what you have decided: Width, Height and Depth each `=` a value,
   minimize or maximize (off = free), plus optional ones such as Tweeter height = 950 or Baffle area: minimize. The **Free parameters** card shows what each dimension and
   vent choice is fixed by, and a slider or chooser for whatever is still free: move it to pick a design.
   A round vent is always a standard drain pipe, so its size is one button per pipe instead of a slider
   (the pipes and their bends can be edited in Rules).

Saved designs keep the values, not the link, so they never change when the file does. Loading a
saved design opens it read-only. **Edit a copy** makes it editable.

## Development

Needs [Node.js](https://nodejs.org/) 22 or newer.

```sh
npm install      # once
npm run dev      # app at http://localhost:5173, reloads on every code change
npm test         # unit tests
npm run build    # production build into dist/
```

Every push to `master` runs the tests and publishes the site to GitHub Pages
(`.github/workflows/deploy.yml`). One-time setup: GitHub → Settings → Pages → Source: **GitHub Actions**.

### App doesn't open

- **Address:** use `http://localhost:5173`. The dev server may not answer on `127.0.0.1`, and never on `https://`.
- **Opens in a private window but not in a normal one:** suspect the saved project (or a browser extension). The
  search runs before anything is drawn, so a project that is slow to search leaves the page blank or hanging. To set
  the project aside without losing it, close the app's tabs, open `http://localhost:5173/package.json` (same storage,
  but the app doesn't run) and enter this once in the F12 console:

  ```js
  const k = 'enclosure-generator/v21'; // KEY in src/ui/storage.ts
  const raw = localStorage.getItem(k);
  if (raw) { localStorage.setItem(k + '-backup', raw); copy(raw); localStorage.removeItem(k); }
  ```

  The project is now on the clipboard: paste it into a `.json` file, to find out what is slow and to open it again
  with **Import JSON**. Don't clear the site data: that deletes the backup too.

Docs: [style guide](docs/STYLE_GUIDE.md) · [wishlist](docs/plans/WISHLIST.md) ·
[driver file format](docs/DRIVER_FILE_INSTRUCTIONS.md). VituixCAD files for working with the dev server: `dev-files/` (not used by the tests; their `.vxe` files are in `src/core/testdata/vxe/`).
