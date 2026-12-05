/**
 * STARDUST ASTROLOGY — Natal Chart Intake & Encrypted Vault Form Controller
 * Renders a natal intake form that:
 *   1. Captures client/subject birth details with an "Unknown birth time" toggle (suppressing house/angle
 *      cusps cleanly without NaN or errors).
 *   2. Optionally encrypts and saves the profile into STARDUST_VAULT via StardustNatalVault (PBKDF2 + AES-GCM).
 *   3. Computes a client-side natal or bi-wheel chart via StardustAstroEngine & StardustChartState
 *      and renders it on a StardustZodiacWheel + Exposed Bodies Table, plus supports injecting
 *      targeted natal/bi-wheel reading context into a private Space Weather reading session.
 */
(function (global) {
  "use strict";

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mountNatalIntakeForm(hostElement, options = {}) {
    if (!hostElement) {
      return null;
    }

    const opts = options || {};
    const vaultClient = opts.vaultClient || (global.StardustNatalVault?.createClient
      ? global.StardustNatalVault.createClient()
      : null);

    let lastComputedProfile = null;

    hostElement.innerHTML = `
      <div class="ni-shell">
        <form id="niForm" class="ni-form-panel" novalidate>
          <div class="ni-section-head">
            <h2>Natal Birth Data Intake</h2>
            <p class="ni-muted">All ephemeris calculations run locally in your browser. Optional vault save encrypts birth details client-side before KV storage.</p>
          </div>

          <div class="ni-grid-2">
            <div class="ni-field">
              <label for="niDisplayName">Name or Label</label>
              <input type="text" id="niDisplayName" name="displayName" placeholder="e.g., Janie or Client A" required />
            </div>
            <div class="ni-field">
              <label for="niBirthDate">Birth Date</label>
              <input type="date" id="niBirthDate" name="birthDate" required />
            </div>
          </div>

          <div class="ni-grid-2">
            <div class="ni-field">
              <label for="niBirthTime">Birth Time (24h or local)</label>
              <input type="time" id="niBirthTime" name="birthTime" step="60" />
            </div>
            <div class="ni-field ni-checkbox-field">
              <label class="ni-check-label">
                <input type="checkbox" id="niUnknownTime" name="unknownBirthTime" />
                <span>Unknown birth time (suppresses house cusps / houses shown as "—")</span>
              </label>
            </div>
          </div>

          <div class="ni-grid-3">
            <div class="ni-field">
              <label for="niPlaceLabel">Birth Place</label>
              <input type="text" id="niPlaceLabel" name="placeLabel" placeholder="City, State / Country" value="Birmingham, AL, USA" />
            </div>
            <div class="ni-field">
              <label for="niLat">Latitude</label>
              <input type="number" step="0.0001" min="-90" max="90" id="niLat" name="lat" value="33.5186" />
            </div>
            <div class="ni-field">
              <label for="niLon">Longitude</label>
              <input type="number" step="0.0001" min="-180" max="180" id="niLon" name="lon" value="-86.8104" />
            </div>
          </div>

          <div class="ni-grid-2">
            <div class="ni-field">
              <label for="niTz">Timezone / Offset</label>
              <input type="text" id="niTz" name="tz" value="America/Chicago" />
            </div>
            <div class="ni-field">
              <label for="niHouseSystem">House System</label>
              <select id="niHouseSystem" name="houseSystem">
                <option value="whole_sign">Whole Sign</option>
                <option value="placidus">Placidus</option>
                <option value="equal">Equal</option>
              </select>
            </div>
          </div>

          <div class="ni-field">
            <label for="niNotes">Session / Intake Notes (Optional)</label>
            <textarea id="niNotes" name="privateNotes" rows="3" spellcheck="true" placeholder="Questions, focus areas, or context for the reading..."></textarea>
          </div>

          <div class="ni-vault-box">
            <div class="ni-grid-2">
              <div class="ni-field">
                <label for="niPassphrase">Vault Passphrase (for encrypted save)</label>
                <input type="password" id="niPassphrase" name="passphrase" autocomplete="off" placeholder="Optional — required only to save to Vault" />
              </div>
              <div class="ni-field ni-checkbox-field">
                <label class="ni-check-label">
                  <input type="checkbox" id="niSaveVault" name="saveToVault" />
                  <span>Encrypt &amp; save profile to STARDUST_VAULT</span>
                </label>
              </div>
            </div>
          </div>

          <div class="ni-actions">
            <button type="submit" class="btn btn-primary" id="niSubmitBtn">Compute Natal Chart</button>
            <button type="button" class="btn btn-secondary" id="niUseInPrivateSpaceWeatherBtn" disabled>Use in Private Space Weather Reading</button>
            <button type="button" class="btn btn-secondary" id="niClearBtn">Clear Form</button>
          </div>

          <div id="niStatus" class="ni-status" role="status" aria-live="polite"></div>
        </form>

        <div id="niPreviewPanel" class="ni-preview-panel" hidden>
          <div class="ni-preview-head">
            <h3 id="niPreviewTitle">Computed Natal Chart</h3>
            <span id="niPreviewMeta" class="ni-muted"></span>
          </div>
          <div id="niWheelHost"></div>
          <div id="niTableHost" style="margin-top: 14px;"></div>
        </div>
      </div>
    `;

    const form = hostElement.querySelector("#niForm");
    const nameInput = hostElement.querySelector("#niDisplayName");
    const dateInput = hostElement.querySelector("#niBirthDate");
    const timeInput = hostElement.querySelector("#niBirthTime");
    const unknownTimeCb = hostElement.querySelector("#niUnknownTime");
    const placeInput = hostElement.querySelector("#niPlaceLabel");
    const latInput = hostElement.querySelector("#niLat");
    const lonInput = hostElement.querySelector("#niLon");
    const tzInput = hostElement.querySelector("#niTz");
    const houseSysSelect = hostElement.querySelector("#niHouseSystem");
    const notesInput = hostElement.querySelector("#niNotes");
    const passphraseInput = hostElement.querySelector("#niPassphrase");
    const saveVaultCb = hostElement.querySelector("#niSaveVault");
    const useInPrivateBtn = hostElement.querySelector("#niUseInPrivateSpaceWeatherBtn");
    const clearBtn = hostElement.querySelector("#niClearBtn");
    const statusEl = hostElement.querySelector("#niStatus");
    const previewPanel = hostElement.querySelector("#niPreviewPanel");
    const previewTitle = hostElement.querySelector("#niPreviewTitle");
    const previewMeta = hostElement.querySelector("#niPreviewMeta");
    const wheelHost = hostElement.querySelector("#niWheelHost");
    const tableHost = hostElement.querySelector("#niTableHost");

    const hasChartEngine = Boolean(global.StardustAstroEngine && global.StardustZodiacWheel && global.StardustChartState);
    let wheel = null;
    let controller = null;

    function syncTimeFieldState() {
      if (unknownTimeCb.checked) {
        timeInput.value = "";
        timeInput.disabled = true;
      } else {
        timeInput.disabled = false;
      }
    }

    unknownTimeCb.addEventListener("change", syncTimeFieldState);
    syncTimeFieldState();

    function setStatus(msg, isError = false) {
      statusEl.textContent = msg;
      statusEl.classList.toggle("is-error", Boolean(isError));
    }

    function buildBirthIso() {
      const d = (dateInput.value || "").trim();
      if (!d) return null;
      if (unknownTimeCb.checked || !(timeInput.value || "").trim()) {
        return `${d}T12:00:00Z`;
      }
      const t = timeInput.value.trim();
      const hhmm = t.length === 5 ? `${t}:00` : t;
      const parsed = new Date(`${d}T${hhmm}`);
      return Number.isNaN(parsed.getTime()) ? `${d}T12:00:00Z` : parsed.toISOString();
    }

    function readFormProfile() {
      const unknownTime = Boolean(unknownTimeCb.checked) || !(timeInput.value || "").trim();
      return {
        displayName: (nameInput.value || "").trim() || "Unnamed Subject",
        birthDate: (dateInput.value || "").trim(),
        birthTime: unknownTime ? "" : (timeInput.value || "").trim(),
        unknownBirthTime: unknownTime,
        birthPlace: {
          label: (placeInput.value || "").trim() || "Unspecified",
          lat: Number(latInput.value) || 0,
          lon: Number(lonInput.value) || 0,
          tz: (tzInput.value || "").trim() || "UTC"
        },
        preferredHouseSystem: houseSysSelect.value || "whole_sign",
        privateNotes: (notesInput.value || "").trim()
      };
    }

    function activateTargetedSpaceWeather(profile) {
      if (!profile) return;
      if (typeof opts.onApplyToPrivateSpaceWeather === "function") {
        opts.onApplyToPrivateSpaceWeather(profile);
      }
      setStatus(`Applied ${profile.displayName}'s natal chart to Private Space Weather (targeted bi-wheel reading active).`);
    }

    useInPrivateBtn.addEventListener("click", () => {
      const targetProfile = lastComputedProfile || (dateInput.value ? readFormProfile() : null);
      if (!targetProfile || !targetProfile.birthDate) {
        setStatus("Enter a birth date and compute the natal chart first.", true);
        return;
      }
      activateTargetedSpaceWeather(targetProfile);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!dateInput.value) {
        setStatus("Please enter a birth date before computing a natal chart.", true);
        dateInput.focus();
        return;
      }

      const profile = readFormProfile();
      lastComputedProfile = profile;
      useInPrivateBtn.disabled = false;
      const birthIso = buildBirthIso();

      if (hasChartEngine) {
        if (!wheel) {
          wheel = global.StardustZodiacWheel.create(wheelHost, { mode: "natal" });
        }
        if (!controller) {
          controller = global.StardustChartState.createController({
            timestampIso: birthIso,
            wheel,
            tableContainer: tableHost,
            natalProfile: profile
          });
        }

        controller.setState({
          mode: "natal",
          timestampIso: birthIso,
          houseSystem: profile.preferredHouseSystem,
          unknownBirthTime: profile.unknownBirthTime,
          layers: {
            innerNatalRing: true,
            outerTransitRing: false,
            houseCusps: !profile.unknownBirthTime,
            crossRingAspects: false
          }
        });

        previewPanel.hidden = false;
        previewTitle.textContent = `Natal Chart • ${profile.displayName}`;
        previewMeta.textContent = profile.unknownBirthTime
          ? `${profile.birthDate} • Time Unknown (Houses Suppressed: "—")`
          : `${profile.birthDate} at ${profile.birthTime} • ${profile.birthPlace.label} (${profile.preferredHouseSystem})`;
      } else {
        previewPanel.hidden = false;
        previewTitle.textContent = `Natal Intake Captured • ${profile.displayName}`;
        previewMeta.textContent = profile.unknownBirthTime
          ? `${profile.birthDate} • Time Unknown (Houses Suppressed: "—")`
          : `${profile.birthDate} at ${profile.birthTime} • ${profile.birthPlace.label}`;
        wheelHost.innerHTML = "";
        tableHost.innerHTML = `<p class="ni-muted">Profile staged for consultation session (${escapeHtml(profile.birthDate)}).</p>`;
      }

      let vaultSavedMsg = "";
      if (saveVaultCb.checked) {
        if (!vaultClient) {
          setStatus("Natal profile captured, but Vault client is unavailable.", true);
          return;
        }
        const secret = passphraseInput.value;
        if (!secret) {
          setStatus("Enter a Vault passphrase to encrypt and save this profile.", true);
          passphraseInput.focus();
          return;
        }
        try {
          if (!vaultClient.isUnlocked()) {
            await vaultClient.unlock(secret);
          }
          const created = await vaultClient.createProfile(profile, secret);
          vaultSavedMsg = ` Encrypted & saved to Vault (ID: ${created.profile.profileId}).`;
        } catch (err) {
          setStatus(`Profile captured, but Vault save failed: ${err.message}`, true);
          return;
        }
      }

      setStatus(hasChartEngine
        ? `Natal chart computed for ${profile.displayName}.${vaultSavedMsg}`
        : `Intake profile ready for ${profile.displayName}.${vaultSavedMsg}`);
      if (typeof opts.onSubmitProfile === "function") {
        opts.onSubmitProfile(profile);
      }
    });

    clearBtn.addEventListener("click", () => {
      form.reset();
      lastComputedProfile = null;
      useInPrivateBtn.disabled = true;
      syncTimeFieldState();
      previewPanel.hidden = true;
      setStatus("Intake form cleared.");
    });

    return {
      getProfile: readFormProfile,
      escapeHtml
    };
  }

  global.StardustNatalIntake = {
    version: "1.2.0",
    mount: mountNatalIntakeForm
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.StardustNatalIntake;
  }
})(typeof window !== "undefined" ? window : globalThis);
