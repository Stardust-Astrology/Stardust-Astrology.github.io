/**
 * STARDUST ASTROLOGY — Client-Side Encrypted Natal Profile Vault (T-06)
 * Uses Web Crypto PBKDF2 (SHA-256, 310,000 iterations) + AES-GCM (256-bit)
 * to encrypt natal profile payloads in the browser before KV persistence.
 * Keeps plaintext PII out of raw KV records and logs access/auth/CRUD events.
 */
(function (global) {
  "use strict";

  const SCHEMA_ID = "stardust.natal.v1";
  const PBKDF2_ITERATIONS = 310000;
  const LOCAL_INDEX_KEY = "stardust_natal_vault_index_v1";
  const LOCAL_AUDIT_KEY = "stardust_natal_vault_audit_v1";

  function toBase64(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let bin = "";
    for (let i = 0; i < arr.length; i++) {
      bin += String.fromCharCode(arr[i]);
    }
    return btoa(bin);
  }

  function fromBase64(b64) {
    const bin = atob(String(b64 || ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function generateUuidV4() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      const v = ch === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  async function deriveAesKey(passphrase, saltBytes, iterations = PBKDF2_ITERATIONS) {
    if (!passphrase || typeof passphrase !== "string") {
      throw new Error("Vault passphrase is required");
    }
    const subtle = global.crypto?.subtle;
    if (!subtle) {
      throw new Error("Web Crypto subtle API unavailable");
    }
    const enc = new TextEncoder();
    const baseKey = await subtle.importKey(
      "raw",
      enc.encode(passphrase),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: saltBytes,
        iterations,
        hash: "SHA-256"
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptProfilePayload(profileObj, passphrase, profileIdOverride) {
    const profileId = profileIdOverride || profileObj?.profileId || generateUuidV4();
    const updatedAtIso = new Date().toISOString();
    const cleanPayload = {
      profileId,
      displayName: String(profileObj?.displayName || "").trim(),
      birthDate: String(profileObj?.birthDate || "").trim(),
      birthTime: profileObj?.unknownBirthTime ? "" : String(profileObj?.birthTime || "").trim(),
      unknownBirthTime: Boolean(profileObj?.unknownBirthTime),
      birthPlace: {
        label: String(profileObj?.birthPlace?.label || "Birmingham, AL, USA"),
        lat: Number(profileObj?.birthPlace?.lat ?? 33.5186),
        lon: Number(profileObj?.birthPlace?.lon ?? -86.8104),
        tz: String(profileObj?.birthPlace?.tz || "America/Chicago")
      },
      preferredHouseSystem: String(profileObj?.preferredHouseSystem || "placidus"),
      privateNotes: String(profileObj?.privateNotes || "")
    };

    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    global.crypto.getRandomValues(salt);
    global.crypto.getRandomValues(iv);

    const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
    const enc = new TextEncoder();
    const cipherBuf = await global.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      enc.encode(JSON.stringify(cleanPayload))
    );

    return {
      schema: SCHEMA_ID,
      profileId,
      updatedAtIso,
      kdf: {
        algorithm: "PBKDF2",
        hash: "SHA-256",
        iterations: PBKDF2_ITERATIONS,
        saltB64: toBase64(salt)
      },
      cipher: {
        algorithm: "AES-GCM",
        ivB64: toBase64(iv),
        ciphertextB64: toBase64(cipherBuf)
      }
    };
  }

  async function decryptProfileEnvelope(envelope, passphrase) {
    if (!envelope || envelope.schema !== SCHEMA_ID || !envelope.kdf || !envelope.cipher) {
      throw new Error("Invalid encrypted profile envelope");
    }
    const salt = fromBase64(envelope.kdf.saltB64);
    const iv = fromBase64(envelope.cipher.ivB64);
    const cipherBytes = fromBase64(envelope.cipher.ciphertextB64);
    const iterations = Number(envelope.kdf.iterations) || PBKDF2_ITERATIONS;

    const key = await deriveAesKey(passphrase, salt, iterations);
    const plainBuf = await global.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      cipherBytes
    );
    const dec = new TextDecoder();
    return JSON.parse(dec.decode(plainBuf));
  }

  function createNatalVaultClient(options = {}) {
    const apiBase = options.apiBase || "/api/vault/natal";
    const auditEndpoint = options.auditEndpoint || "/api/vault/audit";
    let sessionPassphrase = null;
    const decryptedCache = new Map();
    const envelopeStore = new Map();

    try {
      const rawIdx = global.localStorage?.getItem(LOCAL_INDEX_KEY);
      if (rawIdx) {
        const parsed = JSON.parse(rawIdx);
        for (const [id, env] of Object.entries(parsed || {})) {
          if (env && env.schema === SCHEMA_ID) {
            envelopeStore.set(id, env);
          }
        }
      }
    } catch (_) {}

    function persistLocalEnvelopes() {
      try {
        const obj = Object.fromEntries(envelopeStore.entries());
        global.localStorage?.setItem(LOCAL_INDEX_KEY, JSON.stringify(obj));
      } catch (_) {}
    }

    function appendLocalAudit(event) {
      try {
        const existingRaw = global.localStorage?.getItem(LOCAL_AUDIT_KEY);
        const list = existingRaw ? JSON.parse(existingRaw) : [];
        list.push(event);
        global.localStorage?.setItem(LOCAL_AUDIT_KEY, JSON.stringify(list.slice(-200)));
      } catch (_) {}
    }

    async function recordAudit(action, detail = {}) {
      const entry = {
        timestampIso: new Date().toISOString(),
        scope: "STARDUST_VAULT_NATAL",
        action,
        profileId: detail.profileId || null,
        outcome: detail.outcome || "ok",
        message: detail.message || "Unauthorized access is logged and reported."
      };
      appendLocalAudit(entry);
      try {
        await fetch(auditEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry)
        });
      } catch (_) {}
      return entry;
    }

    async function remotePutEnvelope(envelope) {
      try {
        await fetch(`${apiBase}/${encodeURIComponent(envelope.profileId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(envelope)
        });
      } catch (_) {}
    }

    async function remoteDeleteEnvelope(profileId) {
      try {
        await fetch(`${apiBase}/${encodeURIComponent(profileId)}`, {
          method: "DELETE"
        });
      } catch (_) {}
    }

    async function remoteListEnvelopes() {
      try {
        const res = await fetch(apiBase, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data?.profiles) ? data.profiles : [];
          for (const env of items) {
            if (env && env.profileId && env.schema === SCHEMA_ID) {
              envelopeStore.set(env.profileId, env);
            }
          }
          persistLocalEnvelopes();
        }
      } catch (_) {}
    }

    async function unlock(passphrase) {
      await remoteListEnvelopes();
      const entries = [...envelopeStore.values()];
      if (entries.length > 0) {
        try {
          const samplePlain = await decryptProfileEnvelope(entries[0], passphrase);
          sessionPassphrase = passphrase;
          decryptedCache.set(entries[0].profileId, samplePlain);
          await recordAudit("VAULT_UNLOCK", { profileId: entries[0].profileId, outcome: "success" });
          return { unlocked: true, count: entries.length };
        } catch (err) {
          await recordAudit("VAULT_UNLOCK_FAILED", {
            profileId: entries[0].profileId,
            outcome: "failure",
            message: "Wrong passphrase rejected; unauthorized access is logged and reported."
          });
          throw new Error("Invalid vault passphrase");
        }
      }
      sessionPassphrase = passphrase;
      await recordAudit("VAULT_UNLOCK", { outcome: "success" });
      return { unlocked: true, count: 0 };
    }

    function lock() {
      sessionPassphrase = null;
      decryptedCache.clear();
      recordAudit("VAULT_LOCK", { outcome: "success" });
    }

    async function createProfile(profileData, passphraseOverride) {
      const secret = passphraseOverride || sessionPassphrase;
      if (!secret) {
        await recordAudit("VAULT_CREATE_DENIED", { outcome: "failure" });
        throw new Error("Vault is locked");
      }
      const envelope = await encryptProfilePayload(profileData, secret);
      envelopeStore.set(envelope.profileId, envelope);
      persistLocalEnvelopes();
      await remotePutEnvelope(envelope);
      const decrypted = await decryptProfileEnvelope(envelope, secret);
      decryptedCache.set(envelope.profileId, decrypted);
      await recordAudit("VAULT_PROFILE_CREATE", { profileId: envelope.profileId, outcome: "success" });
      return { profile: decrypted, envelope };
    }

    async function listProfiles(passphraseOverride) {
      const secret = passphraseOverride || sessionPassphrase;
      if (!secret) {
        await recordAudit("VAULT_LIST_DENIED", { outcome: "failure" });
        throw new Error("Vault is locked");
      }
      await remoteListEnvelopes();
      const profiles = [];
      for (const [id, env] of envelopeStore.entries()) {
        try {
          const plain = await decryptProfileEnvelope(env, secret);
          decryptedCache.set(id, plain);
          profiles.push(plain);
        } catch (_) {
          await recordAudit("VAULT_DECRYPT_FAILED", { profileId: id, outcome: "failure" });
        }
      }
      await recordAudit("VAULT_PROFILE_LIST", { outcome: "success" });
      return profiles;
    }

    async function updateProfile(profileId, patchData, passphraseOverride) {
      const secret = passphraseOverride || sessionPassphrase;
      if (!secret) {
        await recordAudit("VAULT_UPDATE_DENIED", { profileId, outcome: "failure" });
        throw new Error("Vault is locked");
      }
      const existingEnv = envelopeStore.get(profileId);
      if (!existingEnv) {
        throw new Error("Profile not found");
      }
      const currentPlain = await decryptProfileEnvelope(existingEnv, secret);
      const merged = {
        ...currentPlain,
        ...patchData,
        birthPlace: {
          ...(currentPlain.birthPlace || {}),
          ...(patchData?.birthPlace || {})
        },
        profileId
      };
      const updatedEnv = await encryptProfilePayload(merged, secret, profileId);
      envelopeStore.set(profileId, updatedEnv);
      persistLocalEnvelopes();
      await remotePutEnvelope(updatedEnv);
      const plainAfter = await decryptProfileEnvelope(updatedEnv, secret);
      decryptedCache.set(profileId, plainAfter);
      await recordAudit("VAULT_PROFILE_UPDATE", { profileId, outcome: "success" });
      return { profile: plainAfter, envelope: updatedEnv };
    }

    async function deleteProfile(profileId) {
      if (!envelopeStore.has(profileId)) {
        return false;
      }
      envelopeStore.delete(profileId);
      decryptedCache.delete(profileId);
      persistLocalEnvelopes();
      await remoteDeleteEnvelope(profileId);
      await recordAudit("VAULT_PROFILE_DELETE", { profileId, outcome: "success" });
      return true;
    }

    function getRawEnvelope(profileId) {
      return envelopeStore.get(profileId) || null;
    }

    function getAuditLog() {
      try {
        const raw = global.localStorage?.getItem(LOCAL_AUDIT_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (_) {
        return [];
      }
    }

    return {
      isUnlocked: () => Boolean(sessionPassphrase),
      unlock,
      lock,
      createProfile,
      listProfiles,
      updateProfile,
      deleteProfile,
      getRawEnvelope,
      getAuditLog,
      recordAudit
    };
  }

  global.StardustNatalVault = {
    version: "1.0.0",
    schemaId: SCHEMA_ID,
    pbkdf2Iterations: PBKDF2_ITERATIONS,
    encryptProfilePayload,
    decryptProfileEnvelope,
    createClient: createNatalVaultClient
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.StardustNatalVault;
  }
})(typeof window !== "undefined" ? window : globalThis);
