import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { copyFile, mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
// Run against the local DEV01 worker with both Debug iOS apps installed.
const { CLUE_PLAYWRIGHT_PATH, CLUE_IPHONE_17, CLUE_IPHONE_DUO, CLUE_LOOP2_LAN, DEVELOPER_DIR } = process.env;
assert(CLUE_IPHONE_17 && CLUE_IPHONE_DUO && CLUE_LOOP2_LAN, 'Set CLUE_IPHONE_17, CLUE_IPHONE_DUO and CLUE_LOOP2_LAN');
const { chromium } = createRequire(CLUE_PLAYWRIGHT_PATH || import.meta.url)('playwright');
const exec = promisify(execFile);
const browser = await chromium.launch();
const output = resolve(process.argv[2] ?? 'docs/digital/screens/loop2');
await mkdir(output, { recursive: true });
const screenshots = await mkdtemp(resolve(tmpdir(), 'clue-mixed-'));
const devices = [CLUE_IPHONE_17, CLUE_IPHONE_DUO];
const simulator = (args, env = {}) => exec('xcrun', ['simctl', ...args], {
  timeout: 30000, env: { ...process.env, ...(DEVELOPER_DIR ? { DEVELOPER_DIR } : {}), ...env },
});
const solution = { suspectId: 'S05', itemId: 'I07', locationId: 'L07', timeId: 'T09' };
const games = new Map();
const commandQueues = new Map();
const names = ['Native17', 'NativeDuo', 'Web3', 'Web4', 'Web5'];
const ui = `
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (test) => {
  for (let i = 0; i < 270; i++) { const result = test(); if (result) return result; await wait(70); }
  throw Error("Control unavailable at " + location.hash + " " + document.body.innerText.slice(0, 540));
};
const findButton = text => [...document.querySelectorAll("button")].find(b => !b.disabled && b.textContent.trim() === text);
const click = async text => (await until(() => findButton(text))).click();
const input = (el, value) => {
  const prototype = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
};
const joinSeat = async (name, index, code) => {
  const key = "clue-table-player:" + code;
  if (localStorage.getItem(key)) return localStorage.getItem(key);
  const nameField = await until(() => document.querySelector("input[autocomplete=nickname]"));
  await wait(250);
  input(nameField, name);
  await wait(100);
  document.querySelectorAll(".table-join-form fieldset button")[index].click();
  await click("Join Investigation");
  return await until(() => localStorage.getItem(key));
};
const select = async (label, value) => input(await until(() => document.querySelector("select[aria-label='" + label + "']")), value);
const move = async room => (await until(() => [...document.querySelectorAll(".table-move-option")]
  .find(b => !b.disabled && b.querySelector("span")?.textContent.trim() === room))).click();
const pick = async id => (await until(() => [...document.querySelectorAll(".table-dock-card-choice")]
  .find(b => !b.disabled && b.dataset.card === id && b.getAttribute("aria-disabled") !== "true"))).click();
const guess = async (cards, accusation) => {
  if (!accusation) {
    await until(() => findButton("Make a Suggestion") || document.querySelector('select[aria-label="Omit category"]'));
    if (findButton("Make a Suggestion")) await click("Make a Suggestion");
    const omitted = Object.keys({suspectId:1,itemId:1,locationId:1,timeId:1}).find(field => !(field in cards));
    await select("Omit category", omitted);
  }
  for (const [field, label] of Object.entries({ suspectId:"Who", itemId:"What", locationId:"Where", timeId:"When" })) {
    if (cards[field] && !(field === "locationId" && !accusation)) await select(label, cards[field]);
  }
  await click(accusation ? "Submit Accusation" : "Make Suggestion");
};
`;
async function waitFor(label, read, timeoutMs = 24000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const result = await read();
    if (result) return result;
    await delay(100);
  }
  throw Error('Timed out: ' + label);
}
async function request(url, body, token) {
  const res = await fetch(url, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body) });
  const data = await res.json();
  assert(res.ok, JSON.stringify(data));
  return data;
}
async function closeContexts(game) {
  await Promise.all(game.contexts.map(context => context.close()));
}
async function assemble({ qr, count, host }) {
  const address = new URL(qr);
  assert.equal(address.origin, 'http://' + CLUE_LOOP2_LAN + ':5397');
  const code = address.hash.split('/').at(-1);
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert([3, 4, 5].includes(count));
  const api = address.origin + '/api/table/sessions/' + code;
  const helper = 'http://' + address.hostname + ':5398';
  const game = { code, host, count, api, contexts: [], seats: [], state: 'joining' };
  games.set(code, game);
  game.get = (seat) => request(api, undefined, seat?.token);
  game.call = (seat, action, body) => request(api + '/' + action, body, seat?.token);
  for (let i = 0; i < count; i++) {
    const seat = { name: names[i], device: devices[i] };
    game.seats.push(seat);
    if (seat.device) {
      const key = code + '-' + i;
      const endpoint = helper + '/native/' + key;
      const commands = { next: null, ready: null };
      commandQueues.set(key, commands);
      const nativeScript = `void (async () => {` + ui + `
const endpoint = ${JSON.stringify(endpoint)};
const send = async (path, data) => fetch(endpoint + "/" + path, { method: "POST", body: JSON.stringify(data) });
try {
  if (window.clueLoop2Started) return;
  window.clueLoop2Started = true;
  const token = await joinSeat(${JSON.stringify(seat.name)}, ${i}, ${JSON.stringify(code)});
  await send("ready", { token });
  let lastId = null;
  for (;;) {
    const command = await (await fetch(endpoint + "/next", { cache: "no-store" })).json();
    if (command && lastId !== command.id) {
      lastId = command.id;
      try {
        const result = await eval("(async () => {" + command.script + "})()");
        await send("result", { id: command.id, result });
      } catch (error) { await send("result", { id: command.id, error: String(error) }); }
    }
    await wait(80);
  }
} catch (error) { await send("ready", { error: String(error) }); }
})(); return "driver launched";
`;
      await simulator(['launch', '--terminate-running-process', seat.device, 'com.lawsonlee.clue',
        '-serverAddress', address.origin, '-lastRoute', '/phone'], {
        SIMCTL_CHILD_CLUE_DEBUG_LINK: qr, SIMCTL_CHILD_CLUE_DEBUG_JS: nativeScript,
      });
      const ready = await waitFor(seat.name + ' native QR join', () => commands.ready, 55000);
      assert(!ready.error, ready.error);
      seat.token = ready.token;
      seat.run = async script => {
        commands.next = { id: crypto.randomUUID(), script };
        const result = await waitFor(seat.name + ' ' + script, () => commands.result?.id === commands.next.id && commands.result);
        assert(!result.error, result.error);
        return result.result;
      };
      seat.shot = async filename => {
        const name = filename + '.png';
        const file = resolve(screenshots, name);
        await simulator(['io', seat.device, 'screenshot', ...(i === 1 ? ['--display=1'] : []), file]);
        await copyFile(file, resolve(output, name));
      };
    } else {
      const context = await browser.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
      game.contexts.push(context);
      const page = await context.newPage();
      await page.goto(qr);
      seat.run = script => page.evaluate(script => new (Object.getPrototypeOf(async function () {}).constructor)(script)(), ui + script);
      seat.shot = filename => page.screenshot({ path: output + '/' + filename + '.png' });
      seat.token = await seat.run(`return joinSeat(${JSON.stringify(seat.name)}, ${i}, ${JSON.stringify(code)});`);
    }
    assert(seat.token);
    seat.id = (await game.get(seat)).me.playerId;
  }
  console.log(host, count, code, 'joined from QR');
  return game;
}
const quote = JSON.stringify;
const run = (seat, script) => seat.run(script);
const move = (seat, room) => run(seat, `await move(${quote(room)});`);
const click = (seat, text) => run(seat, `await click(${quote(text)});`);
const guess = (seat, cards, accuse = false) => run(seat, `await guess(${quote(cards)}, ${accuse});`);
const atTurn = async (game, number) => waitFor('turn ' + number, async () => {
  const { table } = await game.get();
  return table.turn?.number === number && table.turn;
});
const prefix = game => game.host + '-' + game.count;
async function play(game) {
  const [pro, duo] = game.seats;
  await waitFor('live deal', async () => (await game.get()).table.status === 'active');
  const initial = await game.get();
  assert.equal(initial.me, undefined);
  assert.equal(initial.table.revealedSolution, null);
  assert.equal(initial.table.closing, null);
  const announcement = await waitFor('Inspector deadline', async () => (await game.get()).table.turnIn);
  assert.equal(announcement.scope, 'most-cards');
  assert.match(announcement.message, /most cards/);
  game.state = 'inspector';
  await waitFor('TV Inspector screenshot', () => game.afterInspector);
  const hands = (await Promise.all(game.seats.map(seat => game.get(seat)))).map(view => view.me);
  for (const [i, seat] of game.seats.entries()) {
    assert(hands[i].turnIn);
    if (i < 2) await seat.shot(prefix(game) + '-' + seat.name + '-inspector');
    await run(seat, `await pick(${quote(hands[i].hand.at(-1))});`);
  }
  await waitFor('public Inspector reveal', async () =>
    (await game.get()).table.publicCardEvents.find(event => event.type === 'long-game-turn-in'));
  game.state = 'revealed';
  await waitFor('TV reveal screenshot', () => game.afterReveal);
  const soloGuess = { suspectId: solution.suspectId, itemId: solution.itemId, timeId: solution.timeId };
  async function passInHall(turn) {
    const next = await atTurn(game, turn);
    const seat = game.seats.find(item => item.id === next.playerId);
    const room = (await game.get()).table.positions['S0' + (game.seats.indexOf(seat) + 1)];
    await move(seat, room === 'L01' ? 'Lounge' : 'Hall');
    if (seat === duo && turn >= 3 && !(await game.get(seat)).me.inspectorNotes.length) {
      await click(duo, 'Read Inspector’s Note 1');
    } else {
      await guess(seat, soloGuess);
    }
    await atTurn(game, turn + 1);
  }
  let turn = 1;
  while ((await atTurn(game, turn)).playerId !== pro.id) await passInHall(turn++);
  game.state = 'moving';
  await delay(550);
  const currentRoom = (await game.get()).table.positions.S01;
  assert.equal(currentRoom, 'SPECIAL01');
  await move(pro, 'Hall');
  await waitFor('TV move screenshot', () => game.afterMove);
  const duoHand = (await game.get(duo)).me.hand;
  const firstCard = prefix => duoHand.find(card => card.startsWith(prefix));
  const suspects = firstCard('S'), times = firstCard('T');
  const match = {
    suspectId: suspects ?? solution.suspectId,
    timeId: times ?? solution.timeId,
    ...(duoHand.includes('L01') ? { locationId: 'L01' } : { itemId: solution.itemId }),
  };
  assert(suspects || times || duoHand.includes('L01'), 'Fixture has no Hall disproof candidate');
  await run(duo, `
    window.clueMixedFlights = { sent: false, returned: false };
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-testid="card-flight-sent"]')) window.clueMixedFlights.sent = true;
      if (document.querySelector('.table-dock-card-returning')) window.clueMixedFlights.returned = true;
    });
    observer.observe(document.querySelector('#root'), { subtree: true, attributes: true, childList: true });
  `);
  await guess(pro, match);
  const proposed = (await game.get()).table.suggestion;
  assert.equal(proposed.responderId, duo.id);
  if (proposed.status === 'awaiting-disproof') {
    const { me } = await game.get(duo);
    assert(me.disproofOptions.length > 1);
    await duo.shot(prefix(game) + '-NativeDuo-disprove-choices');
    await run(duo, `await pick(${quote(me.disproofOptions[0])});`);
  }
  await run(pro, 'await until(() => document.querySelector("[data-testid=card-flight-received]"));');
  await pro.shot(prefix(game) + '-Native17-card-received');
  await click(pro, 'All done');
  await waitFor('returned receipt', async () =>
    (await game.get(duo)).me.returnedCards.find(card => card.suggestionId === proposed.id && card.reason === 'acknowledged'));
  await run(duo, 'await until(() => window.clueMixedFlights.sent && window.clueMixedFlights.returned);');
  console.log(game.host, game.count, game.code, 'private flight round trip');
  await atTurn(game, ++turn);
  while ((await atTurn(game, turn)).playerId !== pro.id) await passInHall(turn++);
  await move(pro, 'Evidence Room');
  await guess(pro, { ...solution, itemId: 'I01' }, true);
  await run(pro, 'await until(() => document.querySelector("[aria-label=\\"Accusation penalty\\"]"));');
  await pro.shot(prefix(game) + '-Native17-surrender');
  await run(pro, `(await until(() => document.querySelector('[aria-label="Accusation penalty"] .table-card-grid button:not(:disabled)'))).click();
    await click("Surrender Selected Card");`);
  await waitFor('public surrendered card', async () => (await game.get()).table.publicCardEvents.find(event => event.type === 'surrender'));
  await atTurn(game, ++turn);
  while ((await atTurn(game, turn)).playerId !== pro.id) await passInHall(turn++);
  await move(pro, 'Hall');
  await guess(pro, soloGuess);
  await atTurn(game, ++turn);
  while ((await atTurn(game, turn)).playerId !== pro.id) await passInHall(turn++);
  await move(pro, 'Evidence Room');
  await guess(pro, solution, true);
  const win = await waitFor('winning accusation', async () => {
    const { table } = await game.get();
    return table.status === 'finished' && table;
  });
  assert.equal(win.winnerPlayerId, pro.id);
  assert.deepEqual(win.revealedSolution, solution);
  assert(win.closing);
  assert((await game.get(duo)).me.inspectorNotes.length);
  await Promise.all([pro.shot(prefix(game) + '-Native17-solved'), duo.shot(prefix(game) + '-NativeDuo-solved')]);
  game.state = 'won';
  console.log(game.host, game.count, game.code, 'complete', turn, 'turns');
}
function startPlay(game) {
  play(game).catch(error => {
    game.state = 'failed';
    game.error = error.stack;
    console.error(error);
  });
}
async function webGame() {
  const count = 3;
  const base = 'http://' + CLUE_LOOP2_LAN + ':5397';
  const hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const host = await hostContext.newPage();
  const made = await request(base + '/api/table/sessions', { rules: { minPlayers: count, maxPlayers: count } });
  const code = made.table.code;
  await hostContext.addInitScript(([code, token]) => {
    localStorage.setItem('clue-table-host:' + code, token);
    localStorage.setItem('clue-table-theme:' + code, 'DEV01');
    if (!localStorage.getItem('clue-table-clock:' + code)) {
      localStorage.setItem('clue-table-clock:' + code, JSON.stringify({ startedAt: Date.now() - 3600000, count: 0 }));
    }
  }, [code, made.hostToken]);
  await host.goto(base + '/#/table/host/' + code);
  const qr = await host.getByRole('link', { name: 'join link' }).getAttribute('href');
  const game = await assemble({ qr: new URL(qr, base).href, count, host: 'web' });
  game.contexts.push(hostContext);
  await host.getByRole('button', { name: 'Deal and Begin' }).click();
  startPlay(game);
  await waitFor('web Inspector', () => game.state === 'inspector' || game.error);
  assert(!game.error, game.error);
  await host.getByRole('heading', { name: 'Inspector Brown' }).waitFor();
  await host.screenshot({ path: output + '/web-3-host-inspector.png' });
  game.afterInspector = true;
  await waitFor('web reveal', () => game.state === 'revealed' || game.error);
  assert(!game.error, game.error);
  game.afterReveal = true;
  await waitFor('web moving', () => game.state === 'moving' || game.error);
  assert(!game.error, game.error);
  await host.getByTestId('move-cutscene').waitFor({ timeout: 7000 });
  await host.screenshot({ path: output + '/web-3-host-move.png' });
  game.afterMove = true;
  await waitFor('web win', () => (game.state === 'won' || game.error), 110000);
  assert(!game.error, game.error);
  await host.screenshot({ path: output + '/web-3-host-solved.png' });
  await closeContexts(game);
}
createServer(async (req, res) => {
  if (req.headers.origin === 'http://' + CLUE_LOOP2_LAN + ':5397') {
    res.setHeader('access-control-allow-origin', req.headers.origin);
  }
  res.setHeader('connection', 'close');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'application/json');
  try {
    const [, route, id, action] = req.url.split('/');
    let input;
    if (req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      input = JSON.parse(Buffer.concat(chunks).toString());
    }
    let result = { ok: true };
    if (route === 'join') {
      const game = await assemble({ ...input, host: 'tvos' });
      result.code = game.code;
    } else if (route === 'web') {
      webGame().catch(error => console.error('Web host:', error));
    } else if (route === 'game') {
      const game = games.get(id);
      if (action === 'play') startPlay(game);
      if (action === 'inspector') game.afterInspector = true;
      if (action === 'reveal') game.afterReveal = true;
      if (action === 'move') game.afterMove = true;
      if (action === 'close') await closeContexts(game);
      result = { ok: true, state: game.state, error: game.error };
    } else if (route === 'native') {
      const commands = commandQueues.get(id);
      if (action === 'next') result = commands.next;
      if (action === 'ready' || action === 'result') commands[action] = input;
    }
    res.end(JSON.stringify(result));
  } catch (error) {
    console.error(error);
    res.statusCode = 500;
    res.end(JSON.stringify({ error: String(error) }));
  }
}).listen(5398, '0.0.0.0', () => console.log('MIXED READY'));
