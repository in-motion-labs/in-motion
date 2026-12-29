# In Motion

Turn a year of workouts or travel into a video and downloadable story cards. Pick a source on the [In Motion home page](https://my.year-in-motion.workers.dev/?via=github) or open a studio below. Each one has a **Play sample** button with fictional data.

| Studio | File to choose | Source | Assistant guide |
| --- | --- | --- | --- |
| [Garmin Connect](https://my.year-in-motion.workers.dev/garmin) | Activities CSV | [Studio](web/garmin.html) · [Importer](web/data.mjs) | [Garmin guide](https://my.year-in-motion.workers.dev/assistant) |
| [Strava beta](https://my.year-in-motion.workers.dev/strava) | `activities.csv` from the extracted archive | [Studio](web/strava.html) · [Importer](web/strava-data.mjs) | [Strava guide](https://my.year-in-motion.workers.dev/strava-assistant) |
| [Google Maps Timeline](https://travel.year-in-motion.workers.dev/) | Timeline JSON | [Studio](travel/) · [Importer](travel/src/data.mjs) | [Travel guide](https://travel.year-in-motion.workers.dev/assistant) |

Your browser reads the export, draws the animation and encodes the video on your device. You can use In Motion without an account or API key. The public builds produce silent videos. The hosted soundtracks are separate.

## Garmin Connect

[Open the Garmin studio](https://my.year-in-motion.workers.dev/garmin) · [CSV export instructions](https://my.year-in-motion.workers.dev/garmin-csv-export) · [Garmin importer](web/data.mjs)

![Four example frames showing running, swimming, yearly kilometres and an activity streak](docs/preview.png)

1. On a computer, open [All Activities in Garmin Connect](https://connect.garmin.com/app/activities). Select **All** and scroll back to the earliest workout you want included. Then choose **Export CSV**.
2. Open the Garmin studio and select the CSV. Check the year, distance units and swim totals. A single year is the default, with 2026 selected when available.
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

## Strava

[Open the Strava beta](https://my.year-in-motion.workers.dev/strava) · [Studio template](web/strava.html) · [CSV reader](web/strava-data.mjs) · [Workout review](web/strava.mjs)

1. [Request your archive from Strava](https://www.strava.com/athlete/download_my_account). Extract the ZIP and choose the English `activities.csv` file. If an emailed link fails, try an existing export or **Play sample** while you wait for a fresh link.
2. Choose the time zone for your recap and check any distance units the file leaves out. The importer accepts up to 12 MiB and 50,000 records.
3. Review workouts before creating the video. Private activities can be included in the archive. Uncheck any you want to exclude from the video, gallery and totals.
4. Preview your recap and download an MP4, individual PNGs or a ZIP of cards. Strava and Travel share media files only. Hosted recap links are available for Garmin.

The two fitness studios share [the player](web/app.mjs) and [scene renderer](scenes.cjs). The [build](web/discovery.mjs) combines the common page with source-specific sections for Strava.

## Google Maps Timeline

[Open the Travel studio](https://travel.year-in-motion.workers.dev/) · [Travel source and setup](travel/) · [Timeline reader](travel/src/read.mjs) · [Film renderer](travel/src/cinema.mjs)

Export your Timeline on the phone that records it. Choose the saved JSON, pick a year and review the routes. Hide sensitive locations before saving a widescreen film, vertical reel or story cards. The [Travel README](travel/README.md) covers supported file formats, city matching, trails and rendering options.

## What leaves the device?

In Motion reads your CSV or JSON in memory. Cloudflare serves the hosted pages and assets. The optional assistant shortcuts use public instructions. Keep files, private links and locations out of chat. Review the video and cards before sharing them.

The hosted site counts anonymous actions such as visits, successful imports, exports and shares. It sends fixed action names and repeat flags to the same Cloudflare Worker. Some visits and successful imports also count toward a preset link category such as the CSV guide or a shared recap. This category applies to the current page only. The counters receive no recap data, unique user IDs or links. The browser keeps the last counted UTC day for each action in local storage. Disable usage counts under **Privacy & credits**. The site also honors Global Privacy Control and Do Not Track. The Worker limits event requests by IP and stores only daily and lifetime aggregates. Counts are estimates and can be affected by blocked requests, local storage resets, multiple devices and automated requests.

This public checkout leaves counting disabled by default. It never sends counters to the hosted site. The optional fitness implementation is in [metrics.mjs](web/metrics.mjs) and [metrics-worker.mjs](web/metrics-worker.mjs).

### Garmin recap links

Opening **Share link** in the Garmin studio creates a full link locally.

| Option | What is shared | Lifetime |
| --- | --- | --- |
| Copy link | The full link carries the compressed, unencrypted summary after `#`. The Worker does not store this recap. | No scheduled expiry |
| Create short link | Your browser encrypts the same summary and saves the encrypted bytes on Cloudflare. The short link carries the key after `#`. | 30 days |

**Anyone who has either link can read, save or forward the recap.** Neither link can be revoked. Expiry prevents new retrievals from the short-link service. Recipients may have saved a copy. Use **Use full link** if you need a link without a time limit. If the short-link service is unavailable, the full link remains available in the creator’s dialog.

A summary can include sports, monthly and weekday totals, longest sessions, streaks, milestones, selected places, calorie or climbing totals and comparison dates. Recipients see monthly counts in place of the daily activity ring. Raw CSV rows, workout titles, coordinates and heart rates are excluded. Review the output before sharing.

### Short-link storage

The browser generates a fresh 128-bit AES-GCM key and 96-bit IV per short link. Only the browser needs the key. A SHA-256 digest of the key identifies the record. The Worker accepts a bounded binary POST and a GET at `/api/recaps/<digest>`. Each SQLite-backed Durable Object holds one immutable record with an expiry time. Reads enforce expiry and an alarm deletes the record. The app sends no CSV or video to this endpoint. The Worker applies separate limits to reads and creates. No third-party shortener is involved.

## Run locally

Use Node.js 22.18 or newer and npm. The two projects build independently. Each serves only its own `dist/` folder. Links between projects open the hosted studios.

### Codex Cloud and clean checkouts

Use `sh scripts/cloud-setup.sh` from the repository root as the environment setup command. Allow npm registry access during setup. The script installs the locked dependencies, builds both browser apps and runs their unit tests. It needs no credentials and makes no deployments.

After setup, run `npm --prefix web run dev` or `npm --prefix travel run dev` and open the printed address. Choose **Play sample** to work with fictional data. Each editor runs locally once its assets load. The browser checks below need Chrome and run separately.

### Home, Garmin and Strava

From the repository root, run

```sh
cd web
npm ci
npm test
npm run dev
```

Open the local URL printed by Wrangler. You can test the samples without credentials or a Cloudflare deployment. For a static build, run `npm run build` and serve only `web/dist/` over HTTPS or localhost. A static-only host supports full links. Use Wrangler to enable short links.

For a production build on a host with extensionless HTML routes, set `MOTION_SITE_URL` to your own HTTPS origin when building. This adds canonical URLs, preview metadata, structured data, robots.txt and a sitemap for the chooser, Garmin studio and guides. The default build works on static hosts without directing search engines to another deployment.

### Travel

From the repository root in a second terminal, run

```sh
cd travel
npm ci
npm test
npm run dev
```

Open [Travel on localhost](http://127.0.0.1:8790/). See [Travel tests](travel/README.md#check-the-build) for export and assistant checks.

Serve `travel/dist/` at any path on a static host. The guide uses `./assistant.html`. For a site at the root of its own domain, set `TRAVEL_SITE_URL` to the HTTPS origin when building to add canonical URLs and social preview images.

### How the fitness studios work

| Step | Code |
| --- | --- |
| Parse, deduplicate and summarize CSV records | [data.mjs](web/data.mjs), [strava-data.mjs](web/strava-data.mjs), [sports.mjs](web/sports.mjs) |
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
npm run home
npm run theme
npm run assistants
npm run strava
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

In Motion is an independent project. It is unaffiliated with Garmin, Strava and Google.
