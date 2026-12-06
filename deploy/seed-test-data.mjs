import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({ options: {
  local: { type: "boolean" },
  remote: { type: "boolean" },
  board: { type: "string" },
  "persist-to": { type: "string" },
} });
if (Boolean(args.local) === Boolean(args.remote) || (args.remote && args["persist-to"])) {
  throw new Error("Usage: node deploy/seed-test-data.mjs --local|--remote [--board path/to/board.jpg] [--persist-to path]");
}
const mode = args.local ? "--local" : "--remote";
const persistence = args["persist-to"] ? ["--persist-to", args["persist-to"]] : [];

const directory = new URL("./mysteries/", import.meta.url);
const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
const statements = readdirSync(directory).filter((name) => /^SCN-V2-.*\.json$/.test(name)).sort().map((name) => {
  const scenario = JSON.parse(readFileSync(new URL(name, directory), "utf8"));
  return `INSERT OR IGNORE INTO cached_ai_mysteries (id, audience, scenario_json)
    VALUES (${quote(scenario.id)}, 'table', ${quote(JSON.stringify(scenario))});`;
});

if (args.board) {
  const board = readFileSync(args.board);
  if (board.length < 4 || board.length > 1_400_000 || board[0] !== 0xff || board[1] !== 0xd8 ||
      board.at(-2) !== 0xff || board.at(-1) !== 0xd9) {
    throw new Error("Provide a JPEG board image under 1.4 MB.");
  }
  // Store base64 so D1 returns a compact string. Each import statement fits D1's SQL size limit.
  const encoded = board.toString("base64");
  const chunkSize = 80_000;
  const chunk = (start) => quote(encoded.slice(start, start + chunkSize));
  statements.push(`INSERT INTO private_board (id, jpeg_base64) VALUES (1, ${chunk(0)})
    ON CONFLICT(id) DO UPDATE SET jpeg_base64 = excluded.jpeg_base64;`);
  for (let start = chunkSize; start < encoded.length; start += chunkSize) {
    statements.push(`UPDATE private_board SET jpeg_base64 = jpeg_base64 || ${chunk(start)} WHERE id = 1;`);
  }
}

const temp = mkdtempSync(join(tmpdir(), "clue-test-seed-"));
try {
  const sql = join(temp, "seed.sql");
  writeFileSync(sql, statements.join("\n"), { mode: 0o600 });
  const config = fileURLToPath(new URL("./wrangler.test.jsonc", import.meta.url));
  const root = fileURLToPath(new URL("../", import.meta.url));
  const result = spawnSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", mode,
    "-c", config, "--file", sql, ...persistence], { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
