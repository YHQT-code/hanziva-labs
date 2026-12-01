# HANZIVA Labs

A static catalog of playable demos and open-source projects from HANZIVA Labs. [Browse the catalog](https://yhqt-code.github.io/hanziva-labs/)

Follow published releases and major browser updates in a feed reader. [Atom feed](https://yhqt-code.github.io/hanziva-labs/feed.xml)

## Preview locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`. The page needs no build, dependencies, or runtime scripts.

## DataKit CSV Compare

Compare two local CSV files by a shared key column. The tool preserves leading zeroes and shows changed cells even when rows and columns have been reordered. [Open CSV Compare](https://yhqt-code.github.io/hanziva-labs/datakit/compare/)

CSV Compare can download a JSON summary with the four counts. Select **Include row keys and changed cell values** before downloading to include the exact matching keys and changed cells.

[Download the single-file edition](https://github.com/YHQT-code/hanziva-labs/releases/tag/csv-compare-v0.2.0) and open the HTML in your browser. The file includes the app and can start offline. Use the release checksum to verify the downloaded HTML. [Browser checksum verifier](https://yhqt-code.github.io/hanziva-bundlediff/verify/)

To develop locally, open `/datakit/compare/` on the server above. Run `node --test datakit/compare/compare.test.mjs` from the repository root. To build the portable edition, run `node datakit/compare/package.mjs ./datakit-csv-compare.html`.

## Update the catalog

Keep the visible cards and the structured project list in `index.html` in sync when an officially published demo or source link changes. The repository root contains the GitHub Pages site.

For a public release or major browser update, add an entry to `feed.xml` with its release publication time or the timestamp of the public change in UTC. Use the public release or commit URL as a stable entry ID. Keep the newest entry first and set the feed's `updated` to the latest entry timestamp.

## Artwork and license

Catalog source is MIT licensed. The two previews are local copies from the corresponding HANZIVA Labs project repository and retain their upstream license notices.

- The ferry scene is the public StoryGraph demo cover. [Artwork source](https://github.com/YHQT-code/hanziva-storygraph/blob/3d24147/demo/share.jpg) · [Upstream license](assets/LICENSE.storygraph.txt)
- The screenshot shows BundleDiff's built-in sample. [Image source](https://github.com/YHQT-code/hanziva-bundlediff/blob/2b44515/assets/preview.jpg) · [Upstream license](assets/LICENSE.bundlediff.txt)
