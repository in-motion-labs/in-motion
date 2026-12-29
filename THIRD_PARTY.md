# Credits and licenses

The MIT license in this repository covers the original application. The materials below retain their own licenses. The fitness build writes notices to `dist/third-party.txt`, linked from **Privacy & credits**, and includes the typeface license separately.

## Travel maps and fonts

See the [Travel credits](travel/README.md#credits) for the NASA Earth Observatory Blue Marble and Black Marble imagery, Natural Earth coastlines, the adaptation of the GeoNames city data and the local fonts. The Travel build writes notices to `dist/credits.txt`. The [Travel lockfile](travel/package-lock.json) records dependency versions.

## Fitness geographic data

[GeoNames](https://www.geonames.org/) provides geographic data under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). The local index uses the cities1000 dataset distributed with [geonamescache 3.0.2](https://pypi.org/project/geonamescache/3.0.2/) by Ramiro Gómez. Its [software license](web/assets/geonamescache-license.txt) accompanies the index.

The build sorts records by descending population, filters names, selects one match per normalized spelling, retains only country codes and city names, and gzip-compresses the result. To rebuild the index, install the pinned package separately and run the following command in `web/` with the path to its data file.

```sh
node build.mjs --cities /path/to/geonamescache/data/cities1000.json --cities-only
```

## Typography and runtime

| Component | Terms and use |
| --- | --- |
| [DM Sans](https://github.com/googlefonts/dm-fonts) via [Fontsource](https://fontsource.org/fonts/dm-sans) | SIL Open Font License 1.1. Latin web fonts and decompressed font outlines for drawing. |
| [Mediabunny](https://github.com/Vanilagy/mediabunny) | Mozilla Public License 2.0. The unmodified library handles MP4 media. [Source for version 1.66.8, including the src directory and license](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz). |
| [fflate](https://github.com/101arrowz/fflate) | MIT. Packages gallery images in a ZIP on the device. |
| [Papa Parse](https://github.com/mholt/PapaParse) | MIT. Reads activity files. |
| [opentype.js](https://github.com/opentypejs/opentype.js), tiny-inflate and string.prototype.codepointat | MIT. Parses font outlines and handles text. |

Dependency versions and integrity values are recorded in [package-lock.json](web/package-lock.json). Build and test tools retain the licenses included in their respective packages.
