# Weather Station

Current conditions and up to 30 days of history from the Harbormaster Office weather station, in Eastern Time. It is a static page with no build step and no keys. The browser reads the Data Catalog's public observations service, which collects from Davis WeatherLink every 5 minutes.

- `index.html` draws the page. `weather.mjs` loads and shapes the readings.
- Catalog records: `weather.observed-harbor` and `weather.history-harbor`, edition `2026-12-24.1`.
- Inside WoodBlock the page uses the Tool Kit script and `woodblock.json`. The shell supplies the title and margins. The page also works on its own if the Design System is unavailable.
- Run the tests with `node --test weather-station/tests/*.test.mjs`.

## How the readings are used

- The large wind figure is the 2-minute average. Its gust is the highest in the last 10 minutes.
- History uses the 15-minute archive. Live readings (10-minute average wind) fill in the time the archive has not reached.
- Peak gust times are the end of the record that holds the gust, so they can be up to 15 minutes late.
- The page marks a sensor as not reporting 15 minutes after its last reading. Gaps longer than 40 minutes are left open.
- The station's elevation is set to zero in WeatherLink, so the page shows station pressure and never calls it sea-level pressure.
- The height and exposure of the sensors have not been verified.
- Dashed lines are the National Weather Service marine warning speeds: small craft 25 kt, gale 34, storm 48, hurricane 64.
- The page asks for new readings every 2 minutes, and only while it is visible. It loads two days first, then the rest, and refreshes fetch only what is new.

## Release

Level: Alpha. It is a new, read-only display. If it is down, the readings remain available from the Data Catalog. Release it through the direct Alpha route in the [Tools release instructions](../README.md#alpha-promotion).
