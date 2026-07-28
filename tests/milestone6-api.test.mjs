import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import test from "node:test";
import { promisify } from "node:util";

const base = process.env.GFC_BASE_URL;
const origin = base ? new URL(base).origin : "";
const exec = promisify(execFile);
let ip = 140;
const jar = () => ({ cookie: "", ip: `m6-${ip++}` });
async function call(path, options = {}, client = null) {
  const headers = { ...(options.headers ?? {}), ...(client ? { Origin: origin, "CF-Connecting-IP": client.ip, ...(client.cookie ? { Cookie: client.cookie } : {}) } : {}) };
  const response = await fetch(`${base}${path}`, { ...options, headers }); const setCookie = response.headers.get("set-cookie"); if (client && setCookie) client.cookie = setCookie.split(";")[0]; return { response, body: response.status === 304 ? null : await response.json() };
}
async function command(tableId, actor, snapshot, type, args = {}) { return call(`/api/tables/${tableId}/commands`, { method: "POST", headers: { "Content-Type": "application/json", "X-GFC-CSRF": actor.csrf }, body: JSON.stringify({ expectedVersion: snapshot.version, idempotencyKey: crypto.randomUUID(), command: { type, ...args } }) }, actor.client); }

test("Milestone 6 six-client beta fixture completes 50 convergent hands with conditional polling", { skip: !base }, async () => {
  const startedAt = Date.now(); const hostClient = jar(); const created = await call("/api/tables", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ tableName: "M6 Beta", hostName: "Host", seatCount: 6, startingStack: 1000, smallBlind: 10, bigBlind: 20, hostMode: "seated" }) }, hostClient); assert.equal(created.response.status, 201);
  const tableId = created.body.snapshot.tableId; const clients = [{ client: hostClient, csrf: created.body.snapshot.viewer.csrfToken, playerId: created.body.snapshot.viewer.playerId }];
  for (let index = 1; index < 6; index++) { const client = jar(); const joined = await call(`/api/tables/${tableId}/join`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `Player ${index + 1}` }) }, client); assert.equal(joined.response.status, 201); clients.push({ client, csrf: joined.body.snapshot.viewer.csrfToken, playerId: joined.body.snapshot.viewer.playerId }); }
  let current = (await call(`/api/tables/${tableId}/state`, {}, hostClient)).body.snapshot; current = (await command(tableId, clients[0], current, "start_game")).body.snapshot;
  for (let hand = 1; hand <= 50; hand++) {
    current = (await command(tableId, clients[0], current, "start_hand")).body.snapshot;
    for (let action = 0; action < 30 && current.hand?.street !== "settled"; action++) { if (current.hand.awaitingStreetConfirmation) { current = (await command(tableId, clients[0], current, `confirm_${current.hand.awaitingStreetConfirmation}`)).body.snapshot; continue; } if (current.hand.street === "showdown") { for (const pot of current.hand.pots) current = (await command(tableId, clients[0], current, "select_pot_winners", { potId: pot.id, winnerIds: [pot.eligiblePlayerIds[0]] })).body.snapshot; current = (await command(tableId, clients[0], current, "confirm_settlement")).body.snapshot; continue; } const actorId = current.hand.players.find((player) => player.seat === current.hand.actionSeat)?.id; const actor = clients.find((item) => item.playerId === actorId); assert.ok(actor, `hand ${hand} has an authenticated actor`); const actorState = (await call(`/api/tables/${tableId}/state`, {}, actor.client)).body.snapshot; const actionType = actorState.legalActions.includes("fold") ? "fold" : "check"; assert.ok(actorState.legalActions.includes(actionType)); const acted = await command(tableId, actor, actorState, actionType); assert.equal(acted.response.status, 200); current = acted.body.snapshot; }
    assert.equal(current.hand.street, "settled", `hand ${hand} settled`); assert.equal(current.players.reduce((sum, player) => sum + Number(player.stack), 0), 6000, `hand ${hand} conserves counters`);
    const views = await Promise.all(clients.map((item) => call(`/api/tables/${tableId}/state`, {}, item.client))); assert.ok(views.every((view) => view.response.status === 200 && view.body.snapshot.version === current.version)); assert.ok(views.every((view) => view.body.snapshot.hand.street === "settled"));
  }
  const tag = `"v${current.version}"`; const conditional = await Promise.all(clients.map((item) => call(`/api/tables/${tableId}/state`, { headers: { "If-None-Match": tag } }, item.client))); assert.ok(conditional.every((view) => view.response.status === 304));
  assert.equal(current.recentEvents.some((event) => event.type === "invariant_paused"), false); const ended = await command(tableId, clients[0], current, "end_game", { confirmed: true }); assert.equal(ended.response.status, 200); await exec("npx", ["wrangler", "d1", "execute", "DB", "--local", "--config", "dist/server/wrangler.json", "--persist-to", ".wrangler/state", "--command", `UPDATE tables SET ended_at='2000-01-01T00:00:00.000Z' WHERE table_id='${tableId}'`], { cwd: new URL("../", import.meta.url).pathname }); const retained = await call(`/api/tables/lookup?code=${created.body.snapshot.code}`, {}, clients[0].client); assert.equal(retained.response.status, 410); assert.equal((await call(`/api/tables/${tableId}/state`, {}, clients[0].client)).response.status, 401); console.log(JSON.stringify({ fixture: "m6-six-client-50-hand", hands: 50, clients: 6, finalVersion: ended.body.snapshot.version, elapsedMs: Date.now() - startedAt, retention: "seven-day-delete-proven" }));
});
