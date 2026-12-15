# tools

Small static web tools for the Provincetown Harbormaster office. Deployed to GitHub Pages from `main`.

- [Harbormaster Forecast](harbormaster-forecast/) simulates wind and water levels in Provincetown Harbor. The previous `wind-and-tide/` address redirects here.
- `water-level/` Provincetown Harbor water level and surge forecast (NOAA NWPS gauge PVHM3) in Eastern Time. Static page; the browser fetches live data from `api.water.noaa.gov` and refreshes every 10 minutes. No build step, no server.

## Configuration

- GitHub Actions stores `WINDY_MAP_KEY` in the repository secrets.
- During deployment, `.github/workflows/pages.yml` generates `config.js` and exposes `window.PTOWN_TOOLS_CONFIG.windyMapKey`.
- A tool page loads the config with `<script src="../config.js"></script>` (or `<script src="./config.js"></script>` at the repository root).
- For local work, copy `config.example.js` to `config.js`. Git ignores `config.js`.
- See [docs/windy-and-secrets.md](docs/windy-and-secrets.md) for Windy API options, secret rules, and how to add new keys.

