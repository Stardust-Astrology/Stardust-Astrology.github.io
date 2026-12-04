/**
 * STARDUST ASTROLOGY — Cloudflare Worker KV Handlers for Natal Vault & Space Weather (T-06)
 * Handles encrypted natal profile envelopes (natal:profile:<uuid>), audit logs,
 * and published Space Weather dispatches (spaceweather:day:YYYY-MM-DD / spaceweather:latest)
 * backed by STARDUST_VAULT KV binding while serving static assets cleanly.
 */
function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

async function appendAuditEvent(kv, eventObj) {
  if (!kv) return;
  const entry = {
    timestampIso: eventObj?.timestampIso || new Date().toISOString(),
    scope: eventObj?.scope || "STARDUST_VAULT",
    action: eventObj?.action || "VAULT_EVENT",
    profileId: eventObj?.profileId || null,
    outcome: eventObj?.outcome || "ok",
    message: eventObj?.message || "Unauthorized access is logged and reported."
  };
  const key = `audit:vault:${Date.now()}:${crypto.randomUUID()}`;
  await kv.put(key, JSON.stringify(entry), { expirationTtl: 60 * 60 * 24 * 90 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const kv = env.STARDUST_VAULT;

    if (pathname === "/api/vault/audit" && request.method === "POST") {
      try {
        const body = await request.json();
        await appendAuditEvent(kv, body);
        return jsonResponse({ ok: true, recordedAtIso: new Date().toISOString() }, 201);
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 400);
      }
    }

    if (pathname === "/api/vault/natal" || pathname.startsWith("/api/vault/natal/")) {
      const idPart = pathname.startsWith("/api/vault/natal/")
        ? decodeURIComponent(pathname.slice("/api/vault/natal/".length))
        : "";

      if (!kv) {
        return jsonResponse({ ok: false, error: "STARDUST_VAULT binding missing" }, 503);
      }

      if (request.method === "GET" && !idPart) {
        const listRes = await kv.list({ prefix: "natal:profile:" });
        const profiles = [];
        for (const k of listRes.keys || []) {
          const raw = await kv.get(k.name, { type: "json" });
          if (raw && raw.schema === "stardust.natal.v1") {
            profiles.push(raw);
          }
        }
        await appendAuditEvent(kv, { action: "KV_NATAL_LIST", outcome: "success" });
        return jsonResponse({ ok: true, profiles });
      }

      if (request.method === "PUT" && idPart) {
        const envPayload = await request.json();
        if (!envPayload || envPayload.schema !== "stardust.natal.v1" || !envPayload.cipher?.ciphertextB64) {
          await appendAuditEvent(kv, { action: "KV_NATAL_PUT_REJECTED", profileId: idPart, outcome: "failure" });
          return jsonResponse({ ok: false, error: "Encrypted envelope required" }, 400);
        }
        const key = `natal:profile:${idPart}`;
        await kv.put(key, JSON.stringify(envPayload));
        await appendAuditEvent(kv, { action: "KV_NATAL_PUT", profileId: idPart, outcome: "success" });
        return jsonResponse({ ok: true, key, profileId: idPart });
      }

      if (request.method === "DELETE" && idPart) {
        const key = `natal:profile:${idPart}`;
        await kv.delete(key);
        await appendAuditEvent(kv, { action: "KV_NATAL_DELETE", profileId: idPart, outcome: "success" });
        return jsonResponse({ ok: true, deleted: key });
      }
    }

    if (pathname === "/api/spaceweather/latest" && request.method === "GET") {
      if (!kv) return jsonResponse(null, 200);
      const latest = await kv.get("spaceweather:latest", { type: "json" });
      return jsonResponse(latest || null, 200);
    }

    if (pathname.startsWith("/api/spaceweather/day/")) {
      const dateKey = decodeURIComponent(pathname.slice("/api/spaceweather/day/".length));
      if (!kv) {
        return request.method === "GET" ? jsonResponse(null, 200) : jsonResponse({ ok: false }, 503);
      }
      if (request.method === "GET") {
        const entry = await kv.get(`spaceweather:day:${dateKey}`, { type: "json" });
        return jsonResponse(entry || null, 200);
      }
      if (request.method === "PUT" || request.method === "POST") {
        const payload = await request.json();
        await kv.put(`spaceweather:day:${dateKey}`, JSON.stringify(payload));
        await kv.put("spaceweather:latest", JSON.stringify(payload));
        return jsonResponse({ ok: true, dateKey }, 200);
      }
    }

    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
