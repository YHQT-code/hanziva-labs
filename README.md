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

### Run CSV Compare in a terminal

Use Node.js 24 and npm. Run the published tarball directly from the release URL.

```sh
npm exec --yes --ignore-scripts --package=https://github.com/YHQT-code/hanziva-labs/releases/download/csv-compare-v0.3.0/hanziva-csv-key-diff-0.3.0.tgz -- csv-key-diff --key order_id before.csv after.csv
```

The default JSON report contains four counts. Pass `--include-rows` to include record keys and changed cell text. Exit status is `0` when the files match by key, `1` when records changed, and `2` for invalid input or usage. The same UTF-8, column, and file limits apply to the browser and command.

Use `gh csv-compare` to compare the same CSV path at two local Git revisions by a shared key. [GitHub CLI extension](https://github.com/YHQT-code/gh-csv-compare)

### Check CSV changes in GitHub Actions

Add these steps to a job and set the paths and key column to your repository’s inputs. If the CSVs are generated, add the generation step after checkout and before the comparison.

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  with:
    persist-credentials: false
- uses: YHQT-code/hanziva-labs@csv-compare-v0.3.0
  id: csv-diff
  with:
    before: fixtures/orders-before.csv
    after: fixtures/orders-after.csv
    key: order_id
    fail-on-change: true
```

The action compares only workspace-local files. It publishes the counts `added`, `removed`, `modified`, `unchanged`, and a `changed` flag. Set `fail-on-change` to `true` to fail the step when records differ. Invalid CSV, mismatching columns and invalid keys fail independently of this setting. [Release and checksum](https://github.com/YHQT-code/hanziva-labs/releases/tag/csv-compare-v0.3.0)

## DataKit CSV Join Audit

Estimate row counts for inner, left, right, and full joins before you merge two CSV files. Choose up to three pairs of key columns. The headers can differ between files. The audit matches keys as exact text, shows duplicates and unmatched keys, and counts rows with blank key fields.

Files are processed in your browser. The downloadable JSON report contains counts only. [Open CSV Join Audit](https://yhqt-code.github.io/hanziva-labs/datakit/join/) · [Offline HTML and checksum](https://github.com/YHQT-code/hanziva-labs/releases/tag/csv-join-audit-v0.1.0)

Build the single-file edition with `node datakit/join/package.mjs ./datakit-csv-join-audit.html`.

## Update the catalog

Keep the visible cards and the structured project list in `index.html` in sync when an officially published demo or source link changes. The repository root contains the GitHub Pages site.

For a public release or major browser update, add an entry to `feed.xml` with its release publication time or the timestamp of the public change in UTC. Use the public release or commit URL as a stable entry ID. Keep the newest entry first and set the feed's `updated` to the latest entry timestamp.

## Artwork and license

Catalog source is MIT licensed. The two previews are local copies from the corresponding HANZIVA Labs project repository and retain their upstream license notices.

- The ferry scene is the public StoryGraph demo cover. [Artwork source](https://github.com/YHQT-code/hanziva-storygraph/blob/3d24147/demo/share.jpg) · [Upstream license](assets/LICENSE.storygraph.txt)
- The screenshot shows BundleDiff's built-in sample. [Image source](https://github.com/YHQT-code/hanziva-bundlediff/blob/2b44515/assets/preview.jpg) · [Upstream license](assets/LICENSE.bundlediff.txt)
