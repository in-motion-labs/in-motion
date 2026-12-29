# In Motion

Turn a Garmin Connect activities CSV into a vertical year-in-review video. Your browser reads the file, draws the animation and exports the MP4. No account or API key required.

**[Make a free Garmin year in review](https://my.year-in-motion.workers.dev/?via=github)** · [Export your Garmin Connect CSV](https://my.year-in-motion.workers.dev/garmin-csv-export)

Choose **Play sample** to see a story made with fictional workouts. Pick the sports to include in your own video, then save individual cards for any activity in your file.

![Four example frames showing running, swimming, yearly kilometres and an activity streak](docs/preview.png)

## Make a recap

1. On a computer, open [All Activities in Garmin Connect](https://connect.garmin.com/app/activities). Select **All** and scroll back to the earliest workout you want included. Then choose **Export CSV**.
2. Open In Motion and select the CSV. Check the year, distance units and swim totals. A single year is the default, with 2026 selected when available.
3. Play the preview. Under **Story options**, you can change the cutoff date, compare two or three years, or review places suggested from outdoor run titles. You choose which places appear.
4. Open **Story gallery** to pick cards. Tap a caption for a larger preview, then swipe or use the arrows. One card saves as a 1080 × 1920 PNG. Several save as a ZIP in story order. **Current frame** saves the exact paused moment.
5. You can also create a 9:16 MP4 or open **Share link**. Choose **Create short link** for a 30-day URL, then copy or share it.

All sports recorded in the recap year start selected. Open **Video activities** in the studio or Story gallery, choose at least one sport, then select **Update video**. The app recalculates rankings, totals, highlights, comparisons and shared links from the selected rows. Every sport remains available as a card in your local gallery. When a selection leaves a comparison year empty, the app returns to the recap year and tells you. Changing years starts with all sports again.

Each activity type gets its own illustrated card, including sports recorded only once. Chapters normally last four seconds. Stories with 11–20 chapters fit into 40 seconds. Longer stories extend by 16-second phrases so each card has at least two seconds. The first two link formats still work. New summaries that need extra sport cards use `#v3.`.

Your most frequent activity gets the opening scene. Training time breaks ties. Rides can highlight distance and climbing, swims use metres and pace per 100 m, and timed activities can highlight minutes or sessions. The app skips scenes when the CSV lacks the necessary data. Comparisons use the same calendar cutoff each year.

### Check the file

- Use English column names including `Activity Type`, `Date`, `Time` and `Distance`. Dates should start with `YYYY-MM-DD`. The limits are 12 MiB and 50,000 rows.
- If only 20 workouts appear, load more activities in Garmin Connect before exporting again.
- Explicit swim units take priority. The app estimates missing units from the file setting, distance and duration. Review the totals and override pool and open-water units separately if needed.
- Place suggestions use a local city index. A title can match the wrong city, particularly when several cities share a name.

## What leaves the device?

In Motion reads your CSV in memory and renders on your device. Cloudflare serves the page and assets. No account is required. Opening **Share link** creates a full link locally.

The hosted site counts anonymous actions such as visits, successful imports, exports and shares. It sends fixed action names and repeat flags to the same Cloudflare Worker. Some visits and successful imports also count toward a preset link category such as the CSV guide or a shared recap. This category applies to the current page only. The counters receive no recap data, unique user IDs or links. The browser keeps the last counted UTC day for each action in local storage. Disable usage counts under **Privacy & credits**. The site also honors Global Privacy Control and Do Not Track. The Worker limits event requests by IP and stores only daily and lifetime aggregates. Counts are estimates and can be affected by blocked requests, local storage resets, multiple devices and automated requests.

This public checkout leaves counting disabled by default. It never sends counters to the hosted site. The optional implementation is in [metrics.mjs](web/metrics.mjs) and [metrics-worker.mjs](web/metrics-worker.mjs).

| Option | What is shared | Lifetime |
| --- | --- | --- |
| Copy link | The full link carries the compressed, unencrypted summary after `#`. The Worker does not store this recap. | No scheduled expiry |
| Create short link | Your browser encrypts the same summary and saves the encrypted bytes on Cloudflare. The short link carries the key after `#`. | 30 days |

**Anyone who has either link can read, save or forward the recap.** Neither link can be revoked. Expiry prevents new retrievals from the short-link service. Recipients may have saved a copy. Use **Use full link** if you need a link without a time limit. If the short-link service is unavailable, the full link remains available in the creator’s dialog.

A summary can include sports, monthly and weekday totals, longest sessions, streaks, milestones, selected places, calorie or climbing totals and comparison dates. Recipients see monthly counts in place of the daily activity ring. Raw CSV rows, workout titles, coordinates and heart rates are excluded. Review the output before sharing.

### Short-link storage

The browser generates a fresh 128-bit AES-GCM key and 96-bit IV per short link. Only the browser needs the key. A SHA-256 digest of the key identifies the record. The Worker accepts a bounded binary POST and a GET at `/api/recaps/<digest>`. Each SQLite-backed Durable Object holds one immutable record with an expiry time. Reads enforce expiry and an alarm deletes the record. The app sends no CSV or video to this endpoint. The Worker applies separate limits to reads and creates. No third-party shortener is involved.

## Run locally

Use Node.js 22.18 or newer and npm. From the repository root, run

```sh
cd web
npm ci
npm test
npm run dev
```

Open the local URL printed by Wrangler. No Garmin credentials or Cloudflare deployment are needed. For a static build, run `npm run build` and serve only `web/dist/` over HTTPS or localhost. A static-only host supports full links. Use Wrangler to enable short links.

For a production build on a host with extensionless HTML routes, set `MOTION_SITE_URL` to your own HTTPS origin when building. This adds canonical URLs, preview metadata, structured data, robots.txt and a sitemap for the homepage and CSV guide. The default build works on static hosts without directing search engines to another deployment.

### How it works

| Step | Code |
| --- | --- |
| Parse, deduplicate and summarize CSV records | [data.mjs](web/data.mjs), [sports.mjs](web/sports.mjs) |
| Choose chapters and draw vector artwork | [scenes.cjs](scenes.cjs), [sport-art.cjs](sport-art.cjs), [progress.cjs](progress.cjs), [places.cjs](places.cjs) |
| Run the preview, controls and sharing | [app.mjs](web/app.mjs), [visual.mjs](web/visual.mjs) |
| Draw selected PNGs and package them locally as a ZIP | [gallery.mjs](web/gallery.mjs) |
| Encrypt and retrieve short links | [short.mjs](web/short.mjs), [worker.mjs](web/worker.mjs) |
| Encode H.264 at 30 fps and package the MP4 | [video.mjs](web/video.mjs) |
| Bundle scripts, fonts, city index and notices | [build.mjs](web/build.mjs) |

Preview and export share the same canvas renderer. Video export uses WebCodecs and Mediabunny. It tries 1080 × 1920, then 720 × 1280. Encoder support and available memory vary by device. PNG and link sharing also work without a video encoder.

When music is enabled, the preview decodes the selected track once and draws each frame using the Web Audio clock. The MP4 exporter keeps the original AAC packets. The playback test checks audio timing, seeking, replay and recovery with music enabled. On silent builds it checks that playback makes no audio requests.

This checkout produces silent videos. The optional soundtrack on the hosted site is separate and excluded from this repository and its license.

### Test changes

With Chrome installed and the local server running, open another terminal in `web/`.

```sh
npm run layout
npm run browser
npm run playback
npm run activities
npm run gallery
npm run links
TEST_VIDEO=1 EXPECT_MUSIC=0 npm run browser
```

The layout check needs the fonts produced by the build. It samples animation frames and checks whether the text extends off the canvas or gets covered by later drawing operations. The browser tests exercise file import, comparisons, swimming units, link playback, offline gallery downloads, ZIP contents, cancellation and optional full-resolution video export. The [fixtures](review/examples.mjs) use generated activity records.

To host a copy on Cloudflare Workers, choose a Worker name in [wrangler.jsonc](web/wrangler.jsonc), then run `npx wrangler login` and `npm run deploy` inside `web/`. Wrangler provisions the SQLite-backed Durable Object and rate limit bindings in the configuration. Use unique rate limit namespace IDs if other applications share your account. The Worker handles short links alongside static assets. Running the link test against a deployed `SITE_URL` creates one expiring synthetic record there.

## Contributing and license

Bug reports are welcome. Include the browser, device, expected result and a few **invented** rows that reproduce the problem. Keep real exports, personal links and identifiable screenshots out of issues and pull requests.

The app code and original graphics are available under the [MIT License](LICENSE). See [third-party credits](THIRD_PARTY.md) for the city index, typeface and dependencies.

In Motion is an independent project. It is unaffiliated with Garmin.
