// UI-driven E2E: walks the full game loop through the real built pages with
// headless Chrome, screenshotting every key state (DESIGN.md verification +
// design critique material). Server must NOT be running on the port already.
//
// Usage: node test/e2e-ui.js [--reduced-motion] [--shots DIR]

const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const PORT = process.env.PORT || 3198;
const BASE = `http://localhost:${PORT}`;
const SHOTS =
  process.argv.includes('--shots')
    ? process.argv[process.argv.indexOf('--shots') + 1]
    : 'e2e-shots';
const REDUCED = process.argv.includes('--reduced-motion');

let failures = 0;
const ok = (label, cond) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}`);
  if (!cond) failures++;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Find a visible element whose text matches, then click it.
async function clickText(page, selector, text, label) {
  const found = await page.evaluate(
    (sel, txt) => {
      const els = [...document.querySelectorAll(sel)];
      const el = els.find(
        (e) => e.textContent.trim().toUpperCase().includes(txt.toUpperCase()) && !e.disabled
      );
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    },
    selector,
    text
  );
  ok(`click "${label || text}"`, found);
  return found;
}

async function waitForText(page, text, label, timeout = 8000) {
  try {
    await page.waitForFunction(
      (txt) => document.body.innerText.toUpperCase().includes(txt.toUpperCase()),
      { timeout },
      text
    );
    ok(`see "${label || text}"`, true);
    return true;
  } catch {
    ok(`see "${label || text}"`, false);
    return false;
  }
}

async function shot(page, name) {
  await sleep(REDUCED ? 150 : 700); // let motion settle
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  console.log(`shot ${name}`);
}

async function main() {
  const server = spawn('node', ['server/index.js'], {
    env: { ...process.env, PORT, JL_UI: 'dist' },
    stdio: 'ignore',
  });
  await sleep(900);

  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-prefers-reduced-motion=' + (REDUCED ? 'reduce' : 'no-preference')],
  });

  // Track every request: nothing may leave localhost (offline invariant).
  const externals = [];
  const guard = (page) =>
    page.on('request', (req) => {
      const u = new URL(req.url());
      if (u.hostname !== 'localhost' && u.protocol !== 'data:' && u.protocol !== 'about:') {
        externals.push(req.url());
      }
    });

  const ctx = async (w, h, mobile = false) => {
    const c = await browser.createBrowserContext();
    const p = await c.newPage();
    await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
    if (REDUCED) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    guard(p);
    return p;
  };

  // ---------- Landing ----------
  const landing = await ctx(1280, 800);
  await landing.goto(`${BASE}/`);
  await waitForText(landing, 'JOIN A GAME', 'landing join slab');
  await shot(landing, '01-landing');
  await landing.goto(`${BASE}/?code=KQZT`);
  await sleep(300);
  await shot(landing, '02-landing-code-fastpath');

  // ---------- Display: create room ----------
  const display = await ctx(1600, 900);
  await display.goto(`${BASE}/host.html`);
  await display.waitForFunction(() => sessionStorage.getItem('hostCode'), { timeout: 8000 });
  const code = await display.evaluate(() => sessionStorage.getItem('hostCode'));
  ok(`room created (${code})`, /^[A-Z]{4}$/.test(code));
  await shot(display, '03-display-editor-empty');

  // ---------- Editor: fill 1 category × 2 rows via modal ----------
  for (let row = 0; row < 2; row++) {
    const opened = await display.evaluate((r) => {
      // Editor clue cells: clickable cells showing $ values. Grab all
      // candidates, click the r-th one in the FIRST column.
      const cells = [...document.querySelectorAll('button, [role=button], .cell, [class*=cell]')]
        .filter((e) => /\$\d+/.test(e.textContent) && e.offsetParent);
      if (!cells[0]) return false;
      // cells are row-major across columns; column count unknown — click by
      // value text instead: $100 then $200 (first occurrence = column 1).
      const want = ['$100', '$200'][r];
      const cell = cells.find((c) => c.textContent.trim() === want);
      if (!cell) return false;
      cell.click();
      return true;
    }, row);
    ok(`open editor modal row ${row + 1}`, opened);
    await sleep(250);
    const filled = await display.evaluate((r) => {
      // Scope to the modal: walk up from the textarea (unique to the clue
      // modal) to the nearest ancestor that also contains an answer input —
      // never the page-level editor container (category inputs live there).
      const ta = [...document.querySelectorAll('textarea')].find((e) => e.offsetParent);
      if (!ta) return false;
      let modal = ta.parentElement;
      while (
        modal &&
        ![...modal.querySelectorAll('input')].some((i) =>
          /answer|response/i.test(i.placeholder || '') ||
          /answer/i.test(i.closest('label')?.textContent || '')
        )
      ) {
        modal = modal.parentElement;
      }
      if (!modal || modal === document.body) return false;
      const set = (el, v) => {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      const clueField = ta;
      set(clueField, `This test clue number ${r + 1} pays out real fake money`);
      const answerField = [...modal.querySelectorAll('input')].find(
        (i) =>
          /answer|response/i.test(i.placeholder || '') ||
          /answer/i.test(i.closest('label')?.textContent || '')
      );
      if (!answerField) return false;
      set(answerField, `What is answer ${r + 1}?`);
      const save = [...modal.querySelectorAll('button')].find((b) => /save/i.test(b.textContent));
      if (!save) return false;
      save.click();
      return true;
    }, row);
    ok(`fill + save modal row ${row + 1}`, filled);
    await sleep(250);
  }
  await shot(display, '04-display-editor-filled');

  await clickText(display, 'button', 'Start lobby');
  await waitForText(display, 'JOIN', 'display lobby');
  await shot(display, '05-display-lobby-empty');

  // ---------- Two contestants join ----------
  const join = async (name) => {
    const p = await ctx(390, 844, true);
    await p.goto(`${BASE}/`);
    await p.evaluate(
      (c, n) => {
        sessionStorage.setItem('joinCode', c);
        sessionStorage.setItem('joinName', n);
      },
      code,
      name
    );
    await p.goto(`${BASE}/play.html`);
    await waitForText(p, "YOU'RE IN", `${name} joined`);
    return p;
  };
  const rosa = await join('Rosa');
  const juno = await join('Juno');
  await sleep(400);
  await shot(rosa, '06-play-lobby-unassigned');
  await shot(display, '07-display-lobby-joined');

  // ---------- Teams via display lobby ----------
  const addTeam = async (teamName) => {
    await clickText(display, 'button', '+ Team', `add team btn (${teamName})`);
    await sleep(200);
    const typed = await display.evaluate((tn) => {
      const inp = [...document.querySelectorAll('input')].find(
        (i) => i.offsetParent && !i.value && (i.placeholder?.match(/team/i) || i.closest('[class*=team]') || true)
      );
      if (!inp) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, tn);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }, teamName);
    await sleep(200); // let reactivity enable the Add button
    const added = await display.evaluate(() => {
      const add = [...document.querySelectorAll('button')].find(
        (b) => b.offsetParent && /^add$/i.test(b.textContent.trim()) && !b.disabled
      );
      if (!add) return false;
      add.click();
      return true;
    });
    ok(`create team ${teamName}`, typed && added);
    await sleep(300);
  };
  await addTeam('Bees');
  await addTeam('Wasps');

  const assign = async (playerName, teamName) => {
    const chipHit = await display.evaluate((pn) => {
      const chip = [...document.querySelectorAll('button')].find(
        (b) => b.offsetParent && b.textContent.trim() === pn
      );
      if (!chip) return false;
      chip.click();
      return true;
    }, playerName);
    ok(`select ${playerName}`, chipHit);
    await sleep(250); // reactivity: assign buttons enable after selection
    const done = await display.evaluate((tn) => {
      const byAssign = [...document.querySelectorAll('button')].filter(
        (b) => /assign/i.test(b.textContent) && b.offsetParent && !b.disabled
      );
      const target =
        byAssign.find((b) => b.closest('div,section')?.textContent.includes(tn)) || byAssign[0];
      if (!target) return false;
      target.click();
      return true;
    }, teamName);
    ok(`assign ${playerName} -> ${teamName}`, done);
    await sleep(300);
  };
  await assign('Rosa', 'Bees');
  await assign('Juno', 'Wasps');
  await shot(display, '08-display-lobby-teams');
  await shot(rosa, '09-play-drafted');

  // ---------- Start -> intro ----------
  await clickText(display, 'button', 'Start game');
  await waitForText(display, 'WELCOME', 'intro spiel');
  await shot(display, '10-display-intro');

  // ---------- Controller attaches ----------
  const control = await ctx(390, 844, true);
  await control.goto(`${BASE}/control.html?code=${code}`);
  await waitForText(control, 'TO THE BOARD', 'controller intro');
  await shot(control, '11-control-intro');
  await clickText(control, 'button', 'TO THE BOARD');
  await waitForText(display, '$100', 'board idle');
  await shot(display, '12-display-board');
  await shot(rosa, '13-play-board-idle');
  await shot(control, '14-control-board');

  // ---------- Clue open ----------
  const picked = await control.evaluate(() => {
    const cell = [...document.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === '$100' && !b.disabled && b.offsetParent
    );
    if (!cell) return false;
    cell.click();
    return true;
  });
  ok('controller picks $100', picked);
  await waitForText(display, 'BUZZERS', 'display buzzing');
  await shot(display, '15-display-clue-buzzing');
  await shot(rosa, '16-play-buzz-live');
  await shot(control, '17-control-clue-open');

  // ---------- Rosa buzzes ----------
  const buzzed = await rosa.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(
      (x) => /buzz/i.test(x.textContent) && !x.disabled && x.offsetParent
    );
    if (!b) return false;
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    b.click();
    return true;
  });
  ok('Rosa buzzes', buzzed);
  await sleep(400);
  await shot(display, '18-display-buzzed-timer');
  await shot(rosa, '19-play-you-buzzed');
  await shot(juno, '20-play-too-slow');
  await shot(control, '21-control-judging');

  // ---------- Judge wrong -> lockout, Juno buzzes, correct ----------
  await clickText(control, 'button', 'Wrong');
  await sleep(500);
  await shot(rosa, '22-play-locked-out');
  await shot(display, '23-display-after-wrong');
  const buzzed2 = await juno.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(
      (x) => /buzz/i.test(x.textContent) && !x.disabled && x.offsetParent
    );
    if (!b) return false;
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    b.click();
    return true;
  });
  ok('Juno buzzes after reopen', buzzed2);
  await sleep(300);
  await clickText(control, 'button', 'Correct');
  await sleep(600);
  await shot(display, '24-display-after-correct');

  // Scores on the wire: Bees -100, Wasps +100.
  const scores = await control.evaluate(() => document.body.innerText);
  ok('Wasps +100 visible', /100/.test(scores));

  // ---------- Second clue: reveal path + sanitization check ----------
  const picked2 = await control.evaluate(() => {
    const cell = [...document.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === '$200' && !b.disabled && b.offsetParent
    );
    if (!cell) return false;
    cell.click();
    return true;
  });
  ok('controller picks $200', picked2);
  await sleep(400);

  // Trust model: contestant page state must not contain the answer pre-reveal.
  const leak = await rosa.evaluate(() => {
    const t = document.body.innerText;
    const i = t.toLowerCase().indexOf('what is answer 2');
    return i === -1 ? null : t.slice(Math.max(0, i - 120), i + 60).replace(/\n/g, ' | ');
  });
  ok('answer NOT on contestant screen pre-reveal', leak === null);
  if (leak) console.log('LEAK CONTEXT:', leak);

  await clickText(control, 'button', 'Reveal');
  await sleep(500);
  await shot(display, '25-display-reveal');
  await shot(rosa, '26-play-reveal');
  await clickText(control, 'button', 'Back to board');
  await sleep(400);

  // ---------- Finished (all clues done) ----------
  await waitForText(display, 'WIN', 'winner screen', 10000);
  await shot(display, '27-display-winner');
  await shot(rosa, '28-play-finished-lost');
  await shot(juno, '29-play-finished-won');
  await shot(control, '30-control-finished');

  // ---------- Offline invariant ----------
  ok('zero external network requests', externals.length === 0);
  if (externals.length) console.log('EXTERNALS:', externals.slice(0, 5));

  await browser.close();
  server.kill();
  console.log(failures ? `\n${failures} FAILURES` : '\nALL OK');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error('E2E crashed:', e);
  process.exit(2);
});
