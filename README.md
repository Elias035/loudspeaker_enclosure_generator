# Loudspeaker Enclosure Generator

Finds box dimensions that fit your drivers, vents and net volume. Set the dimensions you have decided
on (e.g. a width range, tweeter height 950 mm), let the performance goals rank what is left, then
save and compare designs.

**Open the app:** https://elias035.github.io/loudspeaker_enclosure_generator/

Nothing to install: it runs in your browser.

## Using it

- **Browser:** Chrome or Edge recommended. Other browsers work, but they can't follow a VituixCAD
  file as it changes (see below).
- **Your data stays in your browser**, on your computer. Nothing is uploaded. Clearing the
  browser's site data deletes your designs, so use **Export JSON** now and then as a backup. **Import
  JSON** brings a backup back, or opens a project on another computer.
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
5. Optional, for the vent: set VituixCAD's input to the intended maximum and save. Copy **VmaxR**
   from VituixCAD's info panel into **Vent requirements**, and set a max air velocity and a min vent
   resonance. **Vent size: auto** then picks a vent with the same Fb that meets both and fits; the
   Design card says what to enter in VituixCAD. See [docs/VENT_REQUIREMENTS.md](docs/VENT_REQUIREMENTS.md).
6. In the Dimensions card, set **Constraints** for what you have decided: W, H and D ranges (min = max fixes one;
   tick **minimize** to keep only the smallest),
   plus e.g. Tweeter height = 950 or Baffle area: smallest. The vent **Goals** (air velocity, vent resonance, vent
   section) then rank what is left. **Free parameters** shows what each dimension and vent choice is fixed by,
   and a slider or chooser for whatever is still free: move it to pick a design.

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

Docs: [style guide](docs/STYLE_GUIDE.md) · [wishlist](docs/plans/WISHLIST.md) ·
[driver file format](docs/DRIVER_FILE_INSTRUCTIONS.md). VituixCAD files for working with the dev server: `dev-files/` (not used by the tests; their `.vxe` files are in `src/core/testdata/vxe/`).
