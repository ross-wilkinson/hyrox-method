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
  assert.doesNotMatch(html + appJs + modelJs, /maximal aerobic|severe intensity/i);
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
});
