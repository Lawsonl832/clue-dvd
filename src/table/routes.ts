import { Hono } from "hono";
import { generateSessionCode } from "../phone/utils";

const table = new Hono<{ Bindings: CloudflareBindings }>();

async function forward(env: CloudflareBindings, code: string, action: string, init: RequestInit) {
  const hubCode = action === "create" ? code : await env.DB
    .prepare("SELECT hub_code FROM digital_table_codes WHERE code = ?").bind(code).first<string>("hub_code");
  if (!hubCode) return Response.json({ error: "Table not found" }, { status: 404 });
  const id = env.PHONE_SESSION_HUB.idFromName(`digital:${hubCode}`);
  const stub = env.PHONE_SESSION_HUB.get(id);
  return stub.fetch(new Request(`https://table-hub/table/${code}/${action}/${hubCode}`, init));
}

table.use("/*", async (c, next) => {
  await next();
  // Headers on a WebSocket upgrade response are immutable.
  if (c.res.status !== 101 && c.res.headers.get("Cache-Control") !== "private, no-store") {
    c.header("Cache-Control", "no-store");
  }
});

table.post("/sessions", async (c) => {
  const body = (await c.req.text()) || "{}";
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateSessionCode(6);
    const response = await forward(c.env, code, "create", { method: "POST", body });
    if (response.status !== 409) return response;
  }
  return c.json({ error: "Failed to allocate a table code" }, 503);
});

const sessionPath = "/sessions/:code";

table.use(`${sessionPath}/*`, async (c, next) => {
  if (!/^[A-Z2-9]{6}$/i.test(c.req.param("code") ?? "")) {
    return c.json({ error: "Table not found" }, 404);
  }
  await next();
});

table.get(sessionPath, (c) => forward(c.env, c.req.param("code").toUpperCase(), "", {
  headers: c.req.raw.headers,
}));
table.get(`${sessionPath}/board`, (c) => forward(c.env, c.req.param("code").toUpperCase(), "board", {
  headers: c.req.raw.headers,
}));
table.get(`${sessionPath}/ws`, (c) => forward(c.env, c.req.param("code").toUpperCase(), "ws", {
  headers: c.req.raw.headers,
}));
table.patch(`${sessionPath}/pad`, async (c) => forward(c.env, c.req.param("code").toUpperCase(), "pad", {
  method: "PATCH", headers: c.req.raw.headers, body: await c.req.text(),
}));
table.post(`${sessionPath}/:action`, async (c) => {
  const action = c.req.param("action");
  if (!["join", "leave", "rotate-code", "add-bot", "remove-bot", "request-start", "start", "deal", "move", "choose-passage-target", "suggest", "disprove", "ack-shown-card", "continue-moment", "interruption", "choose-turn-in", "summon-butler", "read-inspector-note", "look-at-item", "search-room", "answer-observation", "accuse", "ack-accusation", "surrender", "end-turn", "close"].includes(action)) {
    return c.json({ error: "Unknown table endpoint" }, 404);
  }
  return forward(c.env, c.req.param("code").toUpperCase(), action, {
    method: "POST", headers: c.req.raw.headers, body: await c.req.text(),
  });
});

export default table;
