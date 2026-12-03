const ALLOWED_COLLECTIONS = new Set([
  "musings",
  "vox",
  "requests",
  "workbook",
  "studio-draft",
  "studio-drafts"
]);

const JOURNAL_ALLOWED_EMAIL = "janiekaminski00@gmail.com";
const JOURNAL_VAULT_KEY = "journal:private:vault";
const JOURNAL_AUDIT_KEY = "journal:private:audit";
const MAX_AUDIT_ENTRIES = 100;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function getAuthenticatedUser(request) {
  const email =
    request.headers.get("Cf-Access-Authenticated-User-Email") ||
    request.headers.get("cf-access-authenticated-user-email") ||
    "";
  return email.trim();
}

async function appendJournalAudit(env, entry) {
  if (!env.STARDUST_VAULT) return [];
  const raw = await env.STARDUST_VAULT.get(JOURNAL_AUDIT_KEY);
  const existing = raw ? JSON.parse(raw) : [];
  const list = Array.isArray(existing) ? existing : [];
  list.unshift({
    at: new Date().toISOString(),
    ...entry
  });
  const trimmed = list.slice(0, MAX_AUDIT_ENTRIES);
  await env.STARDUST_VAULT.put(JOURNAL_AUDIT_KEY, JSON.stringify(trimmed));
  return trimmed;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Public read-only endpoint for published public Musings (excludes Private Entry)
    if (url.pathname === "/api/public/musings" && request.method === "GET") {
      if (!env.STARDUST_VAULT) {
        return jsonResponse({ entries: [] });
      }
      const raw = await env.STARDUST_VAULT.get("collection:musings");
      const all = raw ? JSON.parse(raw) : [];
      const publicEntries = Array.isArray(all)
        ? all.filter(e => e && e.section !== "Private Entry" && e.visibility !== "private" && e.published !== false)
        : [];
      return jsonResponse({ entries: publicEntries });
    }

    // Janie-Only Private Encrypted Journal API (/api/journal and /api/journal/audit)
    if (url.pathname === "/api/journal" || url.pathname === "/api/journal/audit") {
      const userEmail = getAuthenticatedUser(request);
      const normalizedEmail = userEmail.toLowerCase();
      const country = request.headers.get("CF-IPCountry") || "";

      if (!env.STARDUST_VAULT) {
        return jsonResponse({ error: "STARDUST_VAULT KV binding is not configured." }, 500);
      }

      // Hard single-owner lock: reject and log any caller other than Janiekaminski00@gmail.com
      if (!normalizedEmail || normalizedEmail !== JOURNAL_ALLOWED_EMAIL) {
        await appendJournalAudit(env, {
          event: "UNAUTHORIZED_ACCESS_ATTEMPT",
          severity: "alert",
          email: userEmail || "(unauthenticated)",
          path: url.pathname,
          method: request.method,
          country
        });
        return jsonResponse(
          { error: "Forbidden — This private journal is locked to its sole authorized owner." },
          403
        );
      }

      // Explicit failed-passphrase audit logging from client
      if (url.pathname === "/api/journal/audit" && request.method === "POST") {
        let body = {};
        try {
          body = await request.json();
        } catch (err) {
          body = {};
        }
        const audit = await appendJournalAudit(env, {
          event: body.event === "FAILED_PASSPHRASE" ? "FAILED_PASSPHRASE" : "CLIENT_SECURITY_EVENT",
          severity: "warn",
          email: userEmail,
          country
        });
        return jsonResponse({ ok: true, audit });
      }

      if (url.pathname === "/api/journal" && request.method === "GET") {
        const rawVault = await env.STARDUST_VAULT.get(JOURNAL_VAULT_KEY);
        const vault = rawVault ? JSON.parse(rawVault) : null;
        const audit = await appendJournalAudit(env, {
          event: "VAULT_OPENED",
          severity: "info",
          email: userEmail,
          country
        });
        return jsonResponse({
          ok: true,
          owner: userEmail,
          vault,
          audit
        });
      }

      if (url.pathname === "/api/journal" && (request.method === "PUT" || request.method === "POST")) {
        let payload;
        try {
          payload = await request.json();
        } catch (err) {
          return jsonResponse({ error: "Invalid JSON payload." }, 400);
        }

        if (!payload || !payload.salt || !payload.iv || !payload.ciphertext || !payload.verifier) {
          return jsonResponse({ error: "Encrypted vault envelope is incomplete." }, 400);
        }

        const envelope = {
          version: 1,
          algorithm: "AES-GCM-256",
          kdf: "PBKDF2-SHA256",
          iterations: payload.iterations || 250000,
          salt: payload.salt,
          iv: payload.iv,
          verifier: payload.verifier,
          ciphertext: payload.ciphertext,
          updatedAt: new Date().toISOString()
        };

        await env.STARDUST_VAULT.put(JOURNAL_VAULT_KEY, JSON.stringify(envelope));
        const audit = await appendJournalAudit(env, {
          event: "VAULT_SAVED",
          severity: "info",
          email: userEmail,
          country
        });

        return jsonResponse({
          ok: true,
          owner: userEmail,
          updatedAt: envelope.updatedAt,
          audit
        });
      }

      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    // Authenticated Author & Studio API routes (/api/vault/:collection)
    if (url.pathname.startsWith("/api/vault/")) {
      const userEmail = getAuthenticatedUser(request);
      if (!userEmail) {
        return jsonResponse(
          { error: "Unauthorized — Cloudflare Access Google login required." },
          401
        );
      }

      if (!env.STARDUST_VAULT) {
        return jsonResponse(
          { error: "STARDUST_VAULT KV binding is not configured." },
          500
        );
      }

      const collection = url.pathname.replace("/api/vault/", "").replace(/\/+$/, "");
      if (!ALLOWED_COLLECTIONS.has(collection)) {
        return jsonResponse({ error: "Unknown vault collection." }, 404);
      }

      const kvKey = `collection:${collection}`;

      if (request.method === "GET") {
        const raw = await env.STARDUST_VAULT.get(kvKey);
        const data = raw ? JSON.parse(raw) : (collection === "studio-draft" ? null : []);
        return jsonResponse({
          ok: true,
          user: userEmail,
          collection,
          data
        });
      }

      if (request.method === "PUT" || request.method === "POST") {
        let payload;
        try {
          payload = await request.json();
        } catch (err) {
          return jsonResponse({ error: "Invalid JSON payload." }, 400);
        }

        const valueToStore = payload && Object.prototype.hasOwnProperty.call(payload, "data")
          ? payload.data
          : payload;

        await env.STARDUST_VAULT.put(kvKey, JSON.stringify(valueToStore));
        return jsonResponse({
          ok: true,
          user: userEmail,
          collection,
          savedAt: new Date().toISOString()
        });
      }

      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    // Serve static site assets for all other routes
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
