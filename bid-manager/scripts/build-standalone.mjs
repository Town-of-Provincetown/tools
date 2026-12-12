import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');

function parseOutArg(argv) {
  const idx = argv.indexOf('--out');
  if (idx !== -1 && argv[idx + 1]) {
    return path.resolve(process.cwd(), argv[idx + 1]);
  }
  return null;
}

const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
const cssMatch = rawHtml.match(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["'][^>]*>/i);
const jsMatch = rawHtml.match(/<script[^>]+src=["']([^"']+)["'][^>]*>\s*<\/script>/i);

if (!cssMatch || !jsMatch) {
  throw new Error('Could not locate built CSS and JS asset references in dist/index.html.');
}

const cssRelPath = cssMatch[1].replace(/^\.\//, '');
const jsRelPath = jsMatch[1].replace(/^\.\//, '');

const cssContent = fs.readFileSync(path.join(distDir, cssRelPath), 'utf8').replace(/<\/style/gi, '<\\/style');
const jsContent = fs.readFileSync(path.join(distDir, jsRelPath), 'utf8').replace(/<\/script/gi, '<\\/script');

const standaloneHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bid Manager — Town of Provincetown</title>
  <link
    rel="icon"
    type="image/svg+xml"
    href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%231d3fb8'/%3E%3Cpath d='M9 11h14M9 16h10M9 21h12' stroke='%23ffffff' stroke-width='2.5' stroke-linecap='round'/%3E%3C/svg%3E"
  />
  <style>${cssContent}</style>
</head>
<body>
  <div id="root"></div>
  <script>(function(){${jsContent}})();</script>
</body>
</html>
`;

const defaultOut = path.join(distDir, 'bid-manager-standalone.html');
fs.writeFileSync(defaultOut, standaloneHtml, 'utf8');
console.log(`Wrote standalone bundle: ${defaultOut} (${standaloneHtml.length} bytes)`);

const extraOut = parseOutArg(process.argv.slice(2));
if (extraOut && extraOut !== defaultOut) {
  fs.mkdirSync(path.dirname(extraOut), { recursive: true });
  fs.writeFileSync(extraOut, standaloneHtml, 'utf8');
  console.log(`Copied standalone bundle: ${extraOut}`);
}
