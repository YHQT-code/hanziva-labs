# HANZIVA Labs

A static catalog of open-source projects and browser CSV tools from HANZIVA Labs. [Browse the catalog](https://yhqt-code.github.io/hanziva-labs/) · [Portfolio & governance](PORTFOLIO.md)

Follow published releases and major browser updates in a feed reader. [Atom feed](https://yhqt-code.github.io/hanziva-labs/feed.xml)

## Preview locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`. The page needs no build, dependencies, or runtime scripts.

## Start CSV review in GitHub Actions

CSV Review Starter runs CSV Compare and CSV Join Audit together on synthetic orders and shipments. Create a repository from the template to review row changes and catch unsafe joins before merging. [Browse the starter](https://github.com/YHQT-code/csv-review-starter) · [Use this template](https://github.com/YHQT-code/csv-review-starter/generate)

To configure either action individually, see [CSV comparison](#check-csv-changes-in-github-actions) or [join auditing](#check-csv-joins-in-github-actions).

## DataKit CSV Compare

Compare two local CSV files by a shared key column. The tool preserves leading zeroes and shows changed cells even when rows and columns have been reordered. [Open CSV Compare](https://yhqt-code.github.io/hanziva-labs/datakit/compare/) · [中文 CSV 对账工具](https://yhqt-code.github.io/hanziva-labs/datakit/compare/zh/)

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

Files are processed in your browser. The downloadable JSON report contains counts only. [Open CSV Join Audit](https://yhqt-code.github.io/hanziva-labs/datakit/join/) · [中文 CSV 合并预检](https://yhqt-code.github.io/hanziva-labs/datakit/join/zh/) · [Offline HTML and checksum](https://github.com/YHQT-code/hanziva-labs/releases/tag/csv-join-audit-v0.1.0)

Build the single-file edition with `node datakit/join/package.mjs ./datakit-csv-join-audit.html`.

### Run CSV Join Audit in a terminal

Use Node.js 24 or later and npm. Pass one to three pairs of CSV headers in `--key-pairs`. The example blocks keys that repeat in both files and inner joins projected to exceed 5,000 rows.

```sh
npm exec --yes --ignore-scripts --package=https://github.com/YHQT-code/hanziva-labs/releases/download/csv-join-audit-v0.2.0/hanziva-csv-join-audit-0.2.0.tgz -- \
  csv-join-audit --left orders.csv --right shipments.csv \
  --key-pairs '[{"left":"region","right":"region"},{"left":"order_id","right":"order_ref"}]' \
  --fail-on-many-to-many --max-inner-rows 5000
```

The optional `--max-inner-rows` accepts a non-negative integer and allows a projection equal to the limit. Use `--fail-on-unmatched-left` to flag any unmatched left input row, including rows with a blank key field. Without policy flags, every valid audit exits successfully.

For an audit, exit status `0` means the enabled checks passed. Status `1` means a check failed and the counts-only JSON report is still available on standard output. Status `2` means invalid input or usage and produces no JSON. The command reads both files and leaves them untouched. [CLI release and checksum](https://github.com/YHQT-code/hanziva-labs/releases/tag/csv-join-audit-v0.2.0)

### Check CSV joins in GitHub Actions

Add these steps to a job and replace the CSV paths and key pairs with yours. Paths are relative to the checkout workspace. If the job generates the CSVs, run that step before the audit.

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  with:
    persist-credentials: false
- uses: YHQT-code/hanziva-labs/datakit/join@csv-join-audit-v0.2.0
  id: csv-join
  with:
    left: data/orders.csv
    right: data/shipments.csv
    key-pairs: '[{"left":"region","right":"region"},{"left":"order_id","right":"order_ref"}]'
    fail-on-many-to-many: 'true'
    max-inner-rows: '5000'
    fail-on-unmatched-left: 'true'
```

The three policy inputs are optional. A valid audit publishes `inner-rows`, `left-rows`, `right-rows`, `full-rows`, `many-to-many-keys`, `left-unmatched-rows`, `right-unmatched-rows`, and `policy-passed`. If an enabled check fails, the step fails after publishing these outputs. The action reports counts and leaves the source CSVs untouched.

## Update the catalog

Keep the visible cards and the structured project list in `index.html` in sync when an officially published demo or source link changes. The repository root contains the GitHub Pages site.

For a public release or major browser update, add an entry to `feed.xml` with its release publication time or the timestamp of the public change in UTC. Use the public release or commit URL as a stable entry ID. Keep the newest entry first and set the feed's `updated` to the latest entry timestamp.

## Artwork and license

Catalog source is MIT licensed. Previews are generated from HANZIVA Labs repositories under their respective MIT licenses:

- `assets/datakit-compare.jpg` is a browser capture of DataKit CSV Compare's built-in sample from this repository.
- The screenshot shows BundleDiff's built-in sample. [Image source](https://github.com/YHQT-code/hanziva-bundlediff/blob/2b44515/assets/preview.jpg) · [Upstream license](assets/LICENSE.bundlediff.txt)
- The ferry scene is the public StoryGraph demo cover. [Artwork source](https://github.com/YHQT-code/hanziva-storygraph/blob/3d24147/demo/share.jpg) · [Upstream license](assets/LICENSE.storygraph.txt)
