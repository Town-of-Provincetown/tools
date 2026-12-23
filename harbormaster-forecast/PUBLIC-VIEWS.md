# Forecast public views

The Preset menu starts each preset at Now, on the live map. The atmospheric model supplies both wind and pressure. Wave comparisons start with GFS-Wave (WW3). Extents use the same buttons as the map. Applying a preset resets overlay overrides to the base style defaults. The prior selection of a property or device location stays out of preset links.

| Preset | Extent | Style | Weather | Atmospheric model | Timeline |
| --- | --- | --- | --- | --- | --- |
| Harbor overview | Harbor | Forecast | Wind | ECMWF | 24 h |
| Marine operations | Cape Cod Bay | Nautical | Waves | HRRR | 12 h |
| Coastal flooding | Town | Terrain | Wind, waves and pressure | HRRR | 12 h |
| Storm watch | New England | Forecast | Pressure | GFS | 48 h |

The flooding preset provides environmental context only. It does not predict inundation. Unverified or expired guidance remains unavailable. The simulator is separate.

## URL behavior

- Direct links use the tool URL with a query, for example `?time=now&view=marine`. WoodBlock uses the same query on `#/harbormaster-forecast`.
- Presets add a history entry. Timeline steps and scrubbing replace that entry with a fixed UTC second. Now restores following time. Invalid or repeated preset fields fall back to Harbor overview.
- The address records only preset and time. Share view retains the existing standalone format for custom map settings. Use Share view to include camera, visible layer, style, overlay opacity, primary models and time. Review the selected property or sample coordinates before sharing this standalone link.
- Only Live Map uses the WoodBlock preset and time channel. Stations opens the current station panel. The station cursor is independent of the map.

## My views

Open My views to save the selected preset, camera, style, overlays, layer, primary models and cursor. The selected property and sample are excluded. Names stay in local browser storage, separate from URLs, the WoodBlock channel and the simulator. Up to 24 entries with distinct names of up to 48 characters are supported. An existing view opens with its saved Now or fixed time. To remove a saved entry, choose Delete and then Confirm delete. Escape dismisses the dialog and restores focus. Storage failure leaves sharing and preset selection available.

## Local verification

Serve Tools at /tools/, WoodBlock #10 site at /woodblock/ and Design System #5 at /design-system/ on one loopback origin. From this directory run `node --test tests/*.test.mjs` and `node tests/public-views.cjs http://127.0.0.1:8518` with Playwright Core and Chrome installed. The browser test uses deterministic grid fixtures and the real shell registration. It covers both contexts at 390 and 1280 pixels, reload, fixed UTC across the clock change, Now, history and invalid links.
