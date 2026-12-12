The example project (first visit, and Reset to example) and the files it is linked to, built into the app so the
example works linked without choosing anything (src/core/sample.ts):

- example.json: exported from the app (Export).
- Dayton Audio RS270-4 Bass reflex.vxe: the VituixCAD file in its basis; copy of
  dev-files/VituixCAD/vxe_files/Dayton Audio RS270-4 Bass reflex.vxe.
- VituixCAD_Drivers.txt: the header and the RS270-4 row of VituixCAD's driver database
  (C:\Users\Public\Documents\VituixCAD\Enclosure\VituixCAD_Drivers.txt, 2026-12-12).

After changing any of them, run the tests: example.test.ts checks that the .vxe and the row give the values
example.json stores.
