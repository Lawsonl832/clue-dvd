// Stands in for /api/tts with a voice key set: answers with a bundled MP3. Used by the TV UI tests.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const audio = readFileSync(new URL("../../../public/audio/menu.mp3", import.meta.url));
createServer(async (request, response) => {
  if (request.url !== "/api/tts") return response.writeHead(404).end();
  if (request.method !== "POST") return response.writeHead(200).end();
  if (!/^Bearer [0-9a-f]{48}$/.test(request.headers.authorization ?? "")) return response.writeHead(403).end();
  let body = "";
  for await (const chunk of request) body += chunk;
  try {
    const { code, role, text } = JSON.parse(body);
    if (!/^[A-Z2-9]{6}$/.test(code) || !["butler", "inspector"].includes(role) || !text) {
      return response.writeHead(400).end();
    }
  } catch {
    return response.writeHead(400).end();
  }
  response.writeHead(200, { "Content-Type": "audio/mpeg" }).end(audio);
}).listen(5399, "127.0.0.1");
