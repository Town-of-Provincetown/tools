# Weather Station

Current conditions, a measured and forecast timeline, and up to 30 days of history for the Harbormaster Office weather station, in Eastern Time. It is a static page with no build step and no keys. The browser reads the Data Catalog's public observations service, which collects from Davis WeatherLink every 5 minutes.

- `index.html` draws the page and the History view. `weather.mjs` loads and shapes the readings.
- `forecast.mjs` loads what the station cannot measure. `timeline.mjs` draws the Timeline and the Wind calendar.
- Catalog records: `weather.observed-harbor` and `weather.history-harbor`, edition `2026-12-24.1`.
- Each view has its own address: the page itself for the Timeline, then `#calendar` and `#history`. `woodblock.json` lists the same views, so WoodBlock can name the open one in its header and link to it. Keep the list in step with WoodBlock's `tools.json`.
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

## Where the forecast comes from

Every source is public and needs no key. Each one loads separately, so the page still works when one is down. The page names a source it could not update, tries it again in 2 minutes and stops drawing an answer that is too old.

| What | Source |
| --- | --- |
| Wind, temperature, rain and cloud | National Weather Service grid BOX/103,92 |
| Alerts | National Weather Service, for the harbor and for Cape Cod Bay (ANZ231) |
| Spread of gusts and pressure | The Data Catalog's weather models that have not expired, at MacMillan Pier. At least two must cover a time |
| Measured water level | USGS pier gauge 420259070105600 plus 5.462 ft, the Data Catalog's approved step from NAVD88 to MLLW. NOAA gauge PVHM3 republishes it and stands in when USGS is down |
| Water level, "Surge Forecast" | NOAA forecast for PVHM3, about 3 days, issued every 12 hours. The page says when one is more than 13 hours old |
| Provincetown-tuned forecast (beta) | The Data Catalog's stored forecast runs. It shows only when it was worked out from the NOAA forecast on the page |
| Water level, "Normal Prediction" (the tide alone) | NOAA predictions for station 8446121 |

- The readings, days and hours stay in view while the charts scroll. Keep that header at a fixed height.
- A day's rain total shows only when the whole day is in view.
- Units: `units.mjs` converts what the page shows (knots or mph, °F or °C, inches or mm, inHg or mb). Readings, colors, warning speeds and the CSV stay in the station's units. Water level stays in feet, as in the flood levels and Water Level. The choice is kept in the browser.
- Flood levels are the Weather Service's for PVHM3, in feet above mean lower low water: action 11.5, minor 13, moderate 14, major 15. The colors match Water Level.
- A high or low shows the highest or lowest reading, with a time worked out from the readings around it.

## Release

Level: Alpha. It is a new, read-only display. If it is down, the readings remain available from the Data Catalog. Release it through the direct Alpha route in the [Tools release instructions](../README.md#alpha-promotion).
