# Gold Flow

[GitHub Pages](https://hedoken.github.io/gold-flow/) · [GitHub repository](https://github.com/Hedoken/gold-flow) · [Browse the source](https://gold-flow-desk-ak14.rifejackrabbit128.chatgpt.site/source)

Gold Flow displays changes in gold fund holdings, gold prices, currency reference rates and U.S. yields. Use **+** to choose funds. Selection and theme preferences are local to each browser.

## Running a copy

Use Node.js 22 or newer with the zip command installed. Extract the project, open the directory and run the following commands.

```sh
npm run build
npm run dev
```

Open http://localhost:3000 in a browser. No package installation or API keys are needed. The development server listens on the local computer by default. Set PORT to change its port.

## Editing the project

- page.html contains the dashboard, styles, table calculations and fund picker.
- source.mjs reads and validates the published daily data.
- worker.js handles the dashboard, daily refresh, optional funds and stored reports.
- catalog.json contains the supported listings. The first seven entries match the fixed core columns in snapshot.json. Keep their order intact.
- snapshot.json, markets.json and backups.json are dated fallback data. Live responses can be newer.
- files.mjs serves the read-only source browser and ZIP. build.mjs assembles the project and defines which files are public.
- validation.mjs checks dates, values and report structure before display or storage. Run `npm test` for the offline regression tests in test.mjs.
- dev.mjs runs the local server. package.json contains the build and start commands.

After edits, rebuild and restart the server. The build refreshes the public files and ZIP together. Only include public content in the build list. Keep credentials, local settings and account identifiers out of published files.

## GitHub Pages

The published dashboard uses the docs directory on main. Run `npm run build` and commit docs/index.html when updating the frontend. GitHub Pages serves that file and the original host provides the daily reports and extra fund histories over HTTPS. The server allows the GitHub Pages origin to read these public responses. Deploy server changes separately to the original host.

## Hosting

The build creates dist/server/index.js, a Worker module with a default fetch handler. A compatible server runtime with outbound HTTPS is needed for live data. An optional R2 bucket bound as BUCKET stores reports between requests. Without it the app uses memory and bundled snapshots. The GitHub Pages copy also serves docs/backups.json when the live service is unavailable. These bundled values retain their original report dates. Long tables show 100 rows per page. Totals, period statistics and exports cover the entire chosen range. The original site's scheduled check is separate from this code.

## Data and limitations

[The BOLD Report](https://bold.report/gold/fund-flows) supplies daily holdings, prices and market data. The [ECB](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) supplies FX reference rates. Changes in holdings can include fund expenses and can differ from issuer records. They are a proxy for flows. No intraday feed is included. Check the reporting dates before comparing markets. Third-party data remains subject to the original providers’ terms.

## Issuer checks

The Issuer checks tab compares the latest BOLD ounce balances with SPDR GLD, SPDR GLDM and iShares IAU on the same date. A two-ounce tolerance allows for rounding. The checks run during core refreshes. See audit.mjs and workbook.mjs. SPDR daily changes require matching archive identity, current ounces, and consecutive reporting dates without weekday gaps. IAU checks balances only. Issuer files and balances are excluded from public responses. Use the private file reader for an original SPDR workbook. The browser discards it on reload and cannot authenticate the file.

The remaining funds, worldwide series and USD estimates lack independent checks. The flow, heatmap and market tabs and exports use BOLD estimates even on dates with differences. A passing comparison does not confirm cash flows or historical accuracy. A failed check, a missing date or a lagging source cannot indicate agreement.

The issuer tab also requests GLD and GLDM summaries and historical files directly from SPDR in the visitor's browser. The viewer requires a matching ticker, date and latest ounce count, and withholds stale or conflicting files. The two-fund change excludes IAU and all other funds. Direct results are ephemeral. The site does not proxy these files into its public data or substitute BOLD estimates in this table.

## Global top 10

ETF flows opens with ten listings ranked within the tracked global universe, including gold ETCs. PHYS and MNT are selectable separately. The same basket drives the heatmap, comparisons and export. Open + for a custom selection or My list. Select Top 10 and apply to restore automatic updates. Historical rows use today's selection throughout.

The service combines BOLD gold/summary.json with gold/flows/summary.json. It requires unique name and ticker matches, matching core daily deltas within 2 oz, fresh timestamps and three calendar month fields including the partial current month. Scores use the percentage of peers below each listing on assets in USD (40%), sum of three absolute monthly net changes in ounces (35%) and absolute daily change in ounces (25%). Ties use assets and listing ID. This is a proxy for holdings activity. Exchange turnover and causal price impact are unavailable. Saved rankings retain their date if feeds fail. leaders.json is the dated fallback.
