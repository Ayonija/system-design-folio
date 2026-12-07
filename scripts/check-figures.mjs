// Rule: a stage may name a book figure ("Figure 7-5") only if that same stage shows it with a visible label:
// either the stage's `figure` caption (drawn over the canvas) or the text of its own sandbox widget (`case '<extra>'`).
// Run: npm run check:figures. Exits 1 and lists every stage that names a figure it does not show.
import fs from 'fs';

const chapters = fs.readdirSync('content').filter(f => /^chapter\d+\.ts$/.test(f)).sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7)));
let failures = 0;
for (const file of chapters) {
  const c = file.match(/\d+/)[0];
  const content = fs.readFileSync(`content/${file}`, 'utf8');
  let sandbox = ''; try { sandbox = fs.readFileSync(`components/chapter${c}/sandbox.tsx`, 'utf8'); } catch {}
  for (const stage of content.split(/\n\{ id:'/).slice(1)) {
    const id = stage.match(/^([^']+)/)[1];
    const refs = [...new Set(stage.match(/Figure \d+-\d+/g) ?? [])];
    if (!refs.length) continue;
    const caption = stage.match(/figure:'([^']*)'/)?.[1] ?? '';
    const extra = stage.match(/extra:'([^']+)'/)?.[1];
    let widget = '';
    if (extra) { const i = sandbox.indexOf(`case '${extra}'`); if (i >= 0) { const j = sandbox.indexOf("\n  case '", i + 5); widget = sandbox.slice(i, j < 0 ? undefined : j); } }
    const missing = refs.filter(r => !caption.includes(r) && !widget.includes(r));
    if (missing.length) { failures++; console.log(`chapter ${c}, stage '${id}': names ${missing.join(', ')} but does not show it. Add a figure: caption if the canvas draws it, draw and label it in the sandbox, or reword without the figure number.`); }
  }
}
console.log(failures ? `\n${failures} stage(s) name figures they do not show.` : 'Every figure reference is shown on its own stage.');
process.exit(failures ? 1 : 0);
