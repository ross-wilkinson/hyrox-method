import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const webDir = resolve('web');
const html = readFileSync(resolve(webDir, 'index.html'), 'utf8');
const appJs = readFileSync(resolve(webDir, 'app.js'), 'utf8');
const hyroxCss = readFileSync(resolve(webDir, 'hyrox.css'), 'utf8');
const modelJs = readFileSync(resolve(webDir, 'model.js'), 'utf8');

test('UI invariants: no portfolio bar, squircle favicon intact, separate footer for Other projects', () => {
  assert.ok(!html.includes('rw-portfolio-bar'));
  assert.ok(!hyroxCss.includes('rw-portfolio-bar'));
  assert.ok(!appJs.includes('rw-portfolio-bar'));
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,[^"]*%235C800F/);
  const mainEnd = html.indexOf('</main>');
  const footerStart = html.indexOf('<footer id="other-projects" class="siteFooter"');
  assert.ok(mainEnd > 0 && footerStart > mainEnd, 'Other projects footer must sit outside </main>');
});

test('UI invariants: Zone 5 Maximal intensity and no coaching manual toggle', () => {
  assert.match(modelJs, /name:\s*'Maximal intensity'/);
  assert.doesNotMatch(html + appJs + modelJs, /\bmaximal aerobic\b|\bsevere intensity\b/i);
  assert.doesNotMatch(html + appJs, /coaching manual/i);
});

test('UI invariants: Borg 6-20 and CR10 anchors + expandable guide preserved', () => {
  assert.match(html, /6 = No exertion at all/);
  assert.match(html, /20 = Maximal exertion/);
  assert.match(html, /0 = Nothing at all/);
  assert.match(html, /10 = Extremely strong/);
  assert.match(html, /Absolute max/);
  assert.match(html, /<details class="rpe-details">/);
});

test('UI invariants: proportional 70/10/10/10 spectrum bars and destination-aware ThemeToggle', () => {
  assert.match(hyroxCss, /\.spectrum-bar\s*\{[^}]*grid-template-columns:\s*7fr 1fr 1fr 1fr;/);
  assert.match(html, /id="themeToggle"/);
  assert.match(appJs, /Switch to light theme/);
  assert.match(appJs, /Switch to dark theme/);
  assert.match(appJs, /Switch to system theme/);
  assert.match(appJs, /if \(choice === 'system'\) return sysDark \? 'light' : 'dark';/);
});

test('UI invariants: clinician-tight US English with no exclamation marks in HTML prose', () => {
  const prose = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  assert.ok(!prose.includes('!'), 'Visible HTML copy should not contain exclamation marks');
  assert.ok(!html.toLowerCase().includes('the portfolio'), 'Should use "my portfolio" instead of "the portfolio"');
  assert.ok(html.includes('my portfolio'));
});

test('UI invariants: aligned 70/80/90% spectrum cut-off axis, %HRR zone column, MDC95 + Endure, and footer product cards', () => {
  assert.match(html, /class="tierLegend"/);
  assert.ok(!appJs.includes('Priority · 30–100%</strong>'));
  assert.ok(!appJs.includes('30% &le;'));
  assert.ok(!html.includes('30&ndash;100%'));
  assert.doesNotMatch(html + modelJs, /better fat use|fitter athlete|casual 1\.5/i);
  assert.match(appJs, /<th>%HRR<\/th>/);
  assert.match(html, /MDC<sub>95<\/sub>/);
  assert.match(html, /Alex\s+Hutchinson/);
  assert.match(html, /Endure/);
  assert.match(html, /Measure your own Typical Error \(TE\)/);
  const cardMatches = html.match(/class="footerProductCard"/g) || [];
  assert.equal(cardMatches.length, 6);
  const iconMatches = html.match(/class="footerProductIcon"/g) || [];
  assert.equal(iconMatches.length, 6);
  assert.match(appJs, /class="spectrum-axis"/);
  assert.match(appJs, /class="cutoff-tick cutoff-bronze" style="left: 70%"/);
  assert.match(appJs, /class="cutoff-tick cutoff-silver" style="left: 80%"/);
  assert.match(appJs, /class="cutoff-tick cutoff-gold" style="left: 90%"/);
  assert.match(hyroxCss, /\.cutoff-bronze-lbl\s*\{[^}]*right:\s*30%;/);
  assert.match(hyroxCss, /\.cutoff-silver-lbl\s*\{[^}]*right:\s*20%;/);
  assert.match(hyroxCss, /\.cutoff-gold-lbl\s*\{[^}]*right:\s*0;/);
});

test('UI invariants: 9th full-width Runs card, 10th full-width Roxzone card below stations, Quick-fill bar, and unified 2-step Section 3', () => {
  assert.match(html, /href="#standards">Race &amp; Stations<\/a>/);
  assert.ok(!html.includes('href="#predictor"'));
  assert.match(html, /class="unifiedScoreboard"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /id="tab-splits"[^>]*role="tab"/);
  assert.match(html, /id="tab-gains"[^>]*role="tab"/);
  assert.match(html, /id="panel-splits"[^>]*role="tabpanel"/);
  assert.match(html, /id="panel-gains"[^>]*role="tabpanel"/);
  assert.match(html, /id="quick-fill-bar"/);
  assert.match(html, /data-fill-pct="10"/);
  assert.match(html, /data-fill-pct="50"/);
  assert.match(html, /id="btn-clone-self"/);
  assert.match(html, /id="gap-board"/);
  assert.match(appJs, /std-card-full/);
  assert.match(appJs, /runs-total-pill/);
  assert.match(appJs, /roxzone-total-pill/);
  assert.match(appJs, /allStandardsForDivision/);
  assert.match(appJs, /applyQuickFill/);
  // Ensure quick-fill bar sits above standards-board and Roxzone/Venue sits inside standards-board after stations
  assert.ok(html.indexOf('id="quick-fill-bar"') < html.indexOf('id="standards-board"'));
  assert.ok(!html.slice(0, html.indexOf('id="standards-board"')).includes('id="venue-pick"'));
  assert.match(hyroxCss, /\.std-card-full\s*\{[^}]*grid-column:\s*1 \/ -1;/);
});

test('UI invariants: %HRmax / %HRR reconciliation and Norwegian 4x4 physiology disclosure', () => {
  assert.match(appJs, /<th>%HRmax<\/th>/);
  assert.ok(!appJs.includes('Karvonen reserve'));
  assert.ok(!appJs.includes('For your HR<sub>rest</sub>'));
  assert.match(appJs, /class="zone-desc"/);
  assert.match(hyroxCss, /@media \(min-width: 780px\)[\s\S]*#zone-table\s*\{[^}]*table-layout:\s*fixed;/);
  assert.match(appJs, /reconcileHrTarget/);
  assert.match(html, /id="kpi-fxf-sub"/);
  assert.match(html, /class="rpe-details fxf-details"/);
  assert.match(html, /Why the Norwegian 4&times;4 works/);
  assert.match(html, /30 s on \/ 30 s off/);
  assert.match(html, /rowing ergometer/);
  assert.match(html, /stroke volume/);
  assert.doesNotMatch(html + appJs, /\bleverage\b|\bseamless\b|\bdelve\b|\bcrucial\b|\bunlock\b|\bempower\b|\bharness\b/i);
});
