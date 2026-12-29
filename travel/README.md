# Travel in Motion

Create a silent travel film, vertical reel or seven story cards from a Google Maps Timeline export. Try **Play sample** first for a fictional itinerary. The [hosted studio](https://travel.year-in-motion.workers.dev/) and [all recaps](https://my.year-in-motion.workers.dev/) are also available.

![A fictional itinerary linking London, Tokyo, Bangkok, Dubai and Cape Town](media/travel.jpg)

## Run locally

Use Node.js 22 or newer and npm. From this directory run

```sh
npm ci
npm run dev
```

Open [the local studio](http://127.0.0.1:8790/). To use another port, set `PORT` when starting the server. The server listens on the loopback interface and serves the built files from `dist/`. Restart it to pick up changes. After installing dependencies, the editor works offline. Links to other studios and external documentation require a connection.

## Make your recap

1. Open **How to export your Timeline** for phone instructions. Choose one extracted Timeline JSON file, up to 300 MiB. The reader supports Android `semanticSegments`, iOS activity arrays and older `timelineObjects`. Visits or raw GPS samples alone cannot supply activity distances.
2. Pick a year, distance unit and types of transport. Recorded activities count toward their starting year. Missing activities or incorrect labels can affect the totals.
3. Select **Review cities** to remove uncertain matches and star up to three journeys. The arcs connect approximate cities. The widescreen film can show both legs of a return journey. Removing the connection hides both directions. Turn off **Show routes** to hide place information. Optional trails use rounded points and can still reveal routines.
4. Save an 84-second widescreen film or a 42-second vertical reel. Both are silent H.264 MP4s at 30 fps. A browser with WebCodecs support and an H.264 encoder is required. Full HD can fall back to 720p. The 4K film needs a compatible device, extra memory and about 465 MB of storage. You can also download 1080 × 1920 PNG cards separately or as a ZIP.

The browser parses your file in memory using a local Web Worker. City matching, preview and encoding run on your device. Only the appearance preference is saved in local storage. **Start over** or reload to clear the recap. Downloaded media can reveal dates and travel habits. Review it before sharing.

## Check the build

Run `npm test` for the parser and film tests. With the local server running and Google Chrome installed, run the browser checks in a second terminal from this directory.

```sh
npm run browser
MP4=1 npm run browser
MP4=4k npm run browser
```

The first command checks sample playback, layout, synthetic imports, PNGs and ZIP downloads. The second encodes both formats and checks their dimensions, duration and absence of audio tracks. The optional third command checks 4K. Set `SITE_URL` to your local address if you changed the port.

The **Use with an assistant** guide provides a generic message. Keep your Timeline file and private places out of chat. Run `npm run assistant` to test the guide with stubbed external sites, clipboard and sharing.

## Credits

The application code uses the [repository MIT licence](../LICENSE). Bundled data, imagery and libraries retain their own terms.

- `media/earth.jpg` and `media/lights.jpg` are resized derivatives of NASA Earth Observatory Blue Marble Next Generation and Black Marble imagery (NASA/NOAA).
- `media/night.webp` is a grayscale adaptation of the global 3 km map. The regional light maps `media/atlas1.webp` and `media/atlas2.webp` are cropped and resampled grayscale layers. All three derive from [NASA Earth Observatory’s 2016 Black Marble maps](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/). The WebGL renderer requests the same files for every itinerary. See [NASA’s media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
- `media/coast.bin` contains simplified, delta-encoded [Natural Earth 1:10m coastlines](https://www.naturalearthdata.com/), in the public domain.
- `media/cities.txt` contains names, country codes, populations and coordinates rounded to three decimal places from [GeoNames](https://www.geonames.org/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source is geonamescache 3.0.2, which includes an [MIT notice](media/geonamescache-license.txt).
- The build writes `dist/credits.txt` with map and city credits and the notices for DM Sans, IBM Plex Mono, Barlow Condensed, fflate and [Mediabunny](https://www.npmjs.com/package/mediabunny). Fonts are served locally.
