# Weather Station

Current conditions and one timeline, from 30 days of measured history to 7 days of forecast, for the Harbormaster Office weather station, in Eastern Time. It is a static page with no build step and no keys. The browser reads the Data Catalog's public observations service, which collects from Davis WeatherLink every 5 minutes.

- `index.html` draws the page. `weather.mjs` loads and shapes the readings.
- `forecast.mjs` loads what the station cannot measure. `timeline.mjs` draws the charts. `range.mjs` is the slider that picks the days, and the 1d, 2d, 7d, 14d and All buttons.
- Catalog records: `weather.observed-harbor` and `weather.history-harbor`, edition `2026-12-24.1`.
- The page has one view. The old addresses `#calendar` and `#history` still open it, so keep them in `data-views`. If a view is added, list it in `woodblock.json` and in WoodBlock's `tools.json`.
- Inside WoodBlock the page uses the Tool Kit script and `woodblock.json`. The shell supplies the margins. The page keeps its own heading there.
- The page has no standalone version. A person who opens its address goes to WoodBlock (`data-opens-in` on the Tool Kit script). Another site, such as Notion, frames it with `?embed=page`. Use that address in live tests too. The page still draws if the Design System is unavailable.
- Run the tests with `node --test weather-station/tests/*.test.mjs`.

## How the readings are used

- The large wind figure is the 2-minute average. Its gust is the highest in the last 10 minutes.
- Measured days use the 15-minute archive. Live readings (10-minute average wind) fill in the time the archive has not reached.
- Peak gust times are the end of the record that holds the gust, so they can be up to 15 minutes late.
- The page marks a sensor as not reporting 15 minutes after its last reading. Gaps longer than 40 minutes are left open.
- The station's elevation is set to zero in WeatherLink, so the page shows station pressure and never calls it sea-level pressure.
- The height and exposure of the sensors have not been verified.
- Dashed lines are the National Weather Service marine warning speeds: small craft 25 kt, gale 34, storm 48, hurricane 64.
- The page asks for new readings every 2 minutes, and only while it is visible. It loads two days first, then 8 days, then 30 in the background, and refreshes fetch only what is new.

## Where the forecast comes from

Every source is public and needs no key. Each one loads separately, so the page still works when one is down. The page names a source it could not update, tries it again in 2 minutes and stops drawing an answer that is too old.

| What | Source |
| --- | --- |
| Wind, temperature, rain and cloud | National Weather Service grid BOX/103,92 |
| Alerts | National Weather Service, for the harbor and for Cape Cod Bay (ANZ231) |
| Range of wind and gusts, and pressure | The Data Catalog's weather models that have not expired, at MacMillan Pier. At least two must cover a time |
| Measured water level | USGS pier gauge 420259070105600 plus 5.462 ft, the Data Catalog's approved step from NAVD88 to MLLW. NOAA gauge PVHM3 republishes it and stands in when USGS is down. Older days load every 6 hours |
| Water level, "Surge Forecast" | NOAA forecast for PVHM3, about 3 days, issued every 12 hours. The page says when one is more than 13 hours old |
| Provincetown-tuned forecast (beta) | The Data Catalog's stored forecast runs. It shows only when it was worked out from the NOAA forecast on the page, and the two are more than 0.5 ft apart at some hour still ahead. Then all of it shows |
| Water level, "Normal Prediction" (the tide alone) | NOAA predictions for station 8446121 |

- The readings, days and hours stay in view while the charts scroll. Keep that header at a fixed height.
- The bars in the slider are the strongest gusts, in the gust colors, so a storm is easy to find.
- "Measured days, and download" lists the days in the slider's box and saves their readings as CSV.
- Forecast wind and gusts read as a range, from the lowest to the highest of the Weather Service forecast and the models. One number would look more exact than the forecast is. Where the models do not reach, the Weather Service number has a ~. The dashed lines, colored blocks and slider bars are the Weather Service forecast alone.
- A day's rain total shows only when the whole day is in view. Long spans show rain by the day.
- Units: `units.mjs` converts what the page shows (knots or mph, °F or °C, inches or mm, inHg or mb). Readings, colors, warning speeds and the CSV stay in the station's units. Water level stays in feet, as in the flood levels and Water Level. The choice is kept in the browser.
- Flood levels are the Weather Service's for PVHM3, in feet above mean lower low water: action 11.5, minor 13, moderate 14, major 15. The colors match Water Level.
- A high or low shows the highest or lowest reading, with a time worked out from the readings around it.

## Release

Level: Alpha. It is a new, read-only display. If it is down, the readings remain available from the Data Catalog. Release it through the direct Alpha route in the [Tools release instructions](../README.md#alpha-promotion).
