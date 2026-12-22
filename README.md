# Staff notebook

Write music on a grand staff with an iPad and Pencil. Notes snap to clean notation. Exports PDF and MusicXML (Sibelius, MuseScore).

It is a static site with no build step: host this folder anywhere that serves HTTPS.

- `index.html`: the app (notation, handwriting, export)
- `store.js`: saving in the browser, backups, and linking two devices
- `sw.js`: offline use
- `lib/`: VexFlow, jsPDF, svg2pdf.js, PeerJS and fonts, bundled so nothing else has to stay online

Scores are stored in the browser, not in this repository. Use Scores > Back up to keep a copy.
Linked devices connect directly; the public PeerJS server is used only to introduce them.

To run it locally: `python -m http.server` in this folder, then open http://localhost:8000
