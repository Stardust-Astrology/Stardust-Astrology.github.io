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
  return email.trim();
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
