// Contact sheet of screenshots, so many can be reviewed at once: node tools/sheet.mjs out.png a.png b.png ...
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [out, ...files] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 100 } });
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px;background:#000">${files.map((f) => `<img style="width:100%" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}</body>`);
await p.screenshot({ path: out, fullPage: true });
await b.close();
