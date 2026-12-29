The example projects (Open example…; the first in src/core/sample.ts is also what a first visit opens) and the files they
are linked to, built into the app so the examples work linked without choosing anything (src/core/sample.ts):

- <name>.json: exported from the app (Export JSON). Only its "project" is used; keep "saved" empty.
- <name>.vxe: the VituixCAD file in an example's basis; copies of the ones in dev-files/VituixCAD/vxe_files/.
- VituixCAD_Drivers.txt: the header and the examples' rows of VituixCAD's driver database
  (C:\Users\Public\Documents\VituixCAD\Enclosure\VituixCAD_Drivers.txt; RS270-4: 2026-12-12, the others: 2026-12-30).

To change an example: open it in the app, edit it with "link .vxe" on, Export JSON, and put the export here under the
example's name. If its .vxe changed, copy that here too. The slider positions aren't exported: an example opens on the
first design its constraints keep. To add one, list it in EXAMPLES (sample.ts) and add its .vxe and driver row.

After changing any of them, run the tests: example.test.ts checks that each .vxe and row give the values the .json
stores, and that the example opens on a design that fits.
