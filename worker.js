const ALLOWED_COLLECTIONS = new Set([
  "musings",
  "vox",
  "requests",
  "workbook",
  "studio-draft",
  "studio-drafts"
]);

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
  return email.trim().toLowerCase();
}

async function appendJournalAudit(kv, entry) {
  try {
    const raw = await kv.get("journal:audit");
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    safeList.unshift({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry
    });
    if (safeList.length > 250) safeList.length = 250;
    await kv.put("journal:audit", JSON.stringify(safeList));
    return safeList;
  } catch (err) {
    return [];
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Public read-only endpoint for published public Musings (strictly excludes Private Entry)
    if (url.pathname === "/api/public/musings" && request.method === "GET") {
      if (!env.STARDUST_VAULT) {
        return jsonResponse({ entries: [] });
      }
      const raw = await env.STARDUST_VAULT.get("collection:musings");
      const all = raw ? JSON.parse(raw) : [];
      const publicEntries = Array.isArray(all)
        ? all.filter(
            e =>
              e &&
              e.section !== "Private Entry" &&
              e.visibility !== "private" &&
              e.published !== false
          )
        : [];
      return jsonResponse({ entries: publicEntries });
    }

    // Public read-only endpoint for published Vox Lumina manuscript additions
    if (url.pathname === "/api/public/vox" && request.method === "GET") {
      if (!env.STARDUST_VAULT) {
        return jsonResponse({ passages: [] });
      }
      const raw = await env.STARDUST_VAULT.get("collection:vox");
      const all = raw ? JSON.parse(raw) : [];
      const passages = Array.isArray(all)
        ? all.filter(p => p && p.published !== false)
        : [];
      return jsonResponse({ passages });
    }

    // Public read-only endpoint for published Workbook lessons
    if (url.pathname === "/api/public/workbook" && request.method === "GET") {
      if (!env.STARDUST_VAULT) {
        return jsonResponse({ lessons: [] });
      }
      const raw = await env.STARDUST_VAULT.get("collection:workbook");
      const all = raw ? JSON.parse(raw) : [];
      const lessons = Array.isArray(all)
        ? all.filter(l => l && l.published !== false)
        : [];
      return jsonResponse({ lessons });
    }

    // Tamper-evident single-owner Private Journal API (/api/journal)
    if (url.pathname === "/api/journal") {
      const userEmail = getAuthenticatedUser(request);
      const country = request.headers.get("CF-IPCountry") || "";
      const ua = (request.headers.get("User-Agent") || "").slice(0, 120);

      if (!userEmail) {
        if (env.STARDUST_VAULT) {
          await appendJournalAudit(env.STARDUST_VAULT, {
            event: "UNAUTHENTICATED_BLOCKED",
            email: "unknown",
            country,
            ua,
            severity: "alert"
          });
        }
        return jsonResponse({ error: "Unauthorized — Google login required." }, 401);
      }

      if (!env.STARDUST_VAULT) {
        return jsonResponse({ error: "STARDUST_VAULT KV binding is not configured." }, 500);
      }

      const ownerRaw = await env.STARDUST_VAULT.get("journal:owner");
      let ownerEmail = ownerRaw ? ownerRaw.trim().toLowerCase() : "";

      if (!ownerEmail) {
        ownerEmail = userEmail;
        await env.STARDUST_VAULT.put("journal:owner", ownerEmail);
        await appendJournalAudit(env.STARDUST_VAULT, {
          event: "OWNER_INITIALIZED",
          email: userEmail,
          country,
          ua,
          severity: "info"
        });
      }

      if (userEmail !== ownerEmail) {
        await appendJournalAudit(env.STARDUST_VAULT, {
          event: "UNAUTHORIZED_USER_BLOCKED",
          email: userEmail,
          expectedOwner: ownerEmail,
          country,
          ua,
          severity: "alert"
        });
        return jsonResponse(
          {
            error:
              "Access denied. This private journal is locked to a single owner and this attempt has been logged."
          },
          403
        );
      }

      const vaultKey = `journal:vault:${ownerEmail}`;

      if (request.method === "GET") {
        const [vaultRaw, auditList] = await Promise.all([
          env.STARDUST_VAULT.get(vaultKey),
          appendJournalAudit(env.STARDUST_VAULT, {
            event: "VAULT_OPENED",
            email: userEmail,
            country,
            ua,
            severity: "info"
          })
        ]);

        const vault = vaultRaw ? JSON.parse(vaultRaw) : null;
        return jsonResponse({
          ok: true,
          owner: ownerEmail,
          vault,
          audit: auditList.slice(0, 50)
        });
      }

      if (request.method === "PUT" || request.method === "POST") {
        let payload;
        try {
          payload = await request.json();
        } catch (err) {
          return jsonResponse({ error: "Invalid JSON payload." }, 400);
        }

        if (payload && payload.action === "log_failed_unlock") {
          const auditList = await appendJournalAudit(env.STARDUST_VAULT, {
            event: "FAILED_PASSPHRASE_ATTEMPT",
            email: userEmail,
            country,
            ua,
            severity: "warn"
          });
          return jsonResponse({ ok: true, audit: auditList.slice(0, 50) });
        }

        if (!payload || !payload.vault || typeof payload.vault.ciphertext !== "string") {
          return jsonResponse({ error: "Encrypted vault payload required." }, 400);
        }

        await env.STARDUST_VAULT.put(vaultKey, JSON.stringify(payload.vault));
        const auditList = await appendJournalAudit(env.STARDUST_VAULT, {
          event:
            payload.action === "vault_created"
              ? "PASSPHRASE_VAULT_CREATED"
              : "VAULT_SAVED",
          email: userEmail,
          country,
          ua,
          severity: "info"
        });

        return jsonResponse({
          ok: true,
          owner: ownerEmail,
          savedAt: new Date().toISOString(),
          audit: auditList.slice(0, 50)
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
        const data = raw
          ? JSON.parse(raw)
          : collection === "studio-draft"
          ? null
          : [];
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

        const valueToStore =
          payload && Object.prototype.hasOwnProperty.call(payload, "data")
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
