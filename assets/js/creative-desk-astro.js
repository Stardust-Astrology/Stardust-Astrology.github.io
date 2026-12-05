/**
 * STARDUST ASTROLOGY — Creative Desk 50/50 Split Workbench, Popout Preview & Publish (T-07)
 * Provides a 50/50 split reading and authoring desk with zoom/pan/declutter/presets/hidden-controls,
 * encrypted Natal Profile Vault integration (STARDUST_VAULT), Natal Intake tab/drawer for targeted
 * private Space Weather bi-wheel readings, live Exposed Bodies Table, immutable Save State checkpoint
 * capture, side-by-side popout preview with spellcheck="true", and Publish to Site workflow pushing
 * to spaceweather:day:YYYY-MM-DD and spaceweather:latest.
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

  function todayUtcKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function mountCreativeDeskAstro(hostElement, options = {}) {
    if (!hostElement || !global.StardustAstroEngine || !global.StardustZodiacWheel || !global.StardustChartState) {
      return null;
    }

    const opts = options || {};
    const vaultClient = global.StardustNatalVault?.createClient
      ? global.StardustNatalVault.createClient()
      : null;

    let activeNatalProfile = null;
    let popoutWindow = null;

    hostElement.innerHTML = `
      <div class="cd-astro-shell">
        <div class="cd-astro-toolbar">
          <div class="cd-astro-group">
            <label for="cdModeSelect">Mode</label>
            <select id="cdModeSelect">
              <option value="space_weather">Space Weather</option>
              <option value="natal">Natal</option>
              <option value="bi_wheel">Bi-Wheel</option>
            </select>
          </div>
          <div class="cd-astro-group">
            <label for="cdPresetSelect">Preset</label>
            <select id="cdPresetSelect">
              <option value="">Custom / Current</option>
              <option value="standard_sky">Standard Sky</option>
              <option value="squares_and_triangles">Squares &amp; Triangles Only</option>
              <option value="goddess_and_centaurs">Goddess &amp; Centaurs</option>
              <option value="full_deep_dive">Full Deep-Dive</option>
            </select>
            <button type="button" class="wheel-ctrl-btn" id="cdSavePresetBtn">Save Preset</button>
            <button type="button" class="wheel-ctrl-btn" id="cdSaveDefaultBtn">Save Default</button>
          </div>
          <div class="cd-astro-group">
            <input type="password" id="cdVaultPassphrase" placeholder="Vault passphrase" autocomplete="off" />
            <button type="button" class="wheel-ctrl-btn" id="cdUnlockVaultBtn">Unlock Vault</button>
            <select id="cdNatalProfileSelect" aria-label="Encrypted Natal Profile">
              <option value="">No Natal Profile</option>
            </select>
            <button type="button" class="wheel-ctrl-btn" id="cdToggleIntakeBtn">Natal Intake</button>
          </div>
          <div class="cd-astro-actions">
            <button type="button" class="wheel-ctrl-btn" id="cdSaveCheckpointBtn">Save State</button>
            <button type="button" class="wheel-ctrl-btn" id="cdPreviewPopoutBtn">Popout Preview</button>
            <button type="button" class="wheel-ctrl-btn" id="cdPublishSiteBtn">Publish to Site</button>
          </div>
        </div>

        <div class="cd-astro-status" id="cdAstroStatus">Stardust Astrology workbench ready.</div>

        <div id="cdNatalIntakeDrawer" class="cd-intake-drawer" hidden>
          <div id="cdNatalIntakeMount"></div>
        </div>

        <div class="cd-astro-split">
          <section class="cd-astro-pane cd-pane-left" aria-label="Chart & Exposed Bodies">
            <div id="cdWheelHost"></div>
            <div class="cd-declutter-row">
              <button type="button" class="wheel-ctrl-btn" id="cdToggleControlsBtn">Hide/Show Controls</button>
              <span class="cd-cp-count" id="cdCheckpointCount">0 Checkpoints</span>
            </div>
            <div id="cdControlsDrawer" class="cd-controls-drawer">
              <div class="sc-chips-wrap" id="cdBodyChips"></div>
              <div class="sc-chips-wrap" id="cdAspectChips" style="margin-top: 8px;"></div>
            </div>
            <div class="cd-table-box">
              <h3>Exposed Bodies</h3>
              <div id="cdExposedTableHost"></div>
            </div>
          </section>

          <section class="cd-astro-pane cd-pane-right" aria-label="Reading Notation & Checkpoints">
            <div class="cd-meta-fields">
              <input type="text" id="cdReportTitle" placeholder="Space Weather Dispatch Title" value="Daily Space Weather Dispatch" spellcheck="true" />
              <input type="date" id="cdPublishDate" value="${todayUtcKey()}" />
            </div>
            <label for="cdReadingNoteEditor" class="cd-editor-label">Reading Notation (spellcheck="true")</label>
            <textarea id="cdReadingNoteEditor" rows="8" spellcheck="true" placeholder="Write reading notes, aspect synthesis, or checkpoint commentary..."></textarea>

            <div class="cd-checkpoint-stack">
              <h3>Saved Checkpoints</h3>
              <div id="cdCheckpointListHost"></div>
            </div>
          </section>
        </div>

        <div class="cd-popout-modal" id="cdPopoutModal" hidden>
          <div class="cd-popout-card">
            <div class="cd-popout-head">
              <h3>Side-by-Side Reading Preview (spellcheck="true")</h3>
              <button type="button" class="wheel-ctrl-btn" id="cdClosePopoutBtn">Close Preview</button>
            </div>
            <div id="cdPopoutBody" class="cd-popout-body"></div>
          </div>
        </div>
      </div>
    `;

    const wheelHost = hostElement.querySelector("#cdWheelHost");
    const tableHost = hostElement.querySelector("#cdExposedTableHost");
    const statusEl = hostElement.querySelector("#cdAstroStatus");
    const modeSelect = hostElement.querySelector("#cdModeSelect");
    const presetSelect = hostElement.querySelector("#cdPresetSelect");
    const passphraseInput = hostElement.querySelector("#cdVaultPassphrase");
    const unlockBtn = hostElement.querySelector("#cdUnlockVaultBtn");
    const profileSelect = hostElement.querySelector("#cdNatalProfileSelect");
    const toggleIntakeBtn = hostElement.querySelector("#cdToggleIntakeBtn");
    const intakeDrawer = hostElement.querySelector("#cdNatalIntakeDrawer");
    const intakeMountEl = hostElement.querySelector("#cdNatalIntakeMount");
    const saveCheckpointBtn = hostElement.querySelector("#cdSaveCheckpointBtn");
    const previewPopoutBtn = hostElement.querySelector("#cdPreviewPopoutBtn");
    const publishSiteBtn = hostElement.querySelector("#cdPublishSiteBtn");
    const toggleControlsBtn = hostElement.querySelector("#cdToggleControlsBtn");
    const controlsDrawer = hostElement.querySelector("#cdControlsDrawer");
    const checkpointCountEl = hostElement.querySelector("#cdCheckpointCount");
    const checkpointListHost = hostElement.querySelector("#cdCheckpointListHost");
    const noteEditor = hostElement.querySelector("#cdReadingNoteEditor");
    const titleInput = hostElement.querySelector("#cdReportTitle");
    const dateInput = hostElement.querySelector("#cdPublishDate");
    const popoutModal = hostElement.querySelector("#cdPopoutModal");
    const popoutBody = hostElement.querySelector("#cdPopoutBody");
    const closePopoutBtn = hostElement.querySelector("#cdClosePopoutBtn");

    const wheel = global.StardustZodiacWheel.create(wheelHost, {
      mode: "space_weather"
    });

    const controller = global.StardustChartState.createController({
      timestampIso: new Date().toISOString(),
      wheel,
      tableContainer: tableHost,
      natalProfile: activeNatalProfile
    });

    function setStatus(msg) {
      if (statusEl) statusEl.textContent = msg;
    }

    function applyTargetedNatalReading(profile) {
      if (!profile) return;
      activeNatalProfile = profile;
      modeSelect.value = "bi_wheel";
      controller.setState({
        mode: "bi_wheel",
        timestampIso: new Date().toISOString(),
        houseSystem: profile.preferredHouseSystem || "whole_sign",
        unknownBirthTime: Boolean(profile.unknownBirthTime),
        layers: {
          innerNatalRing: true,
          outerTransitRing: true,
          houseCusps: !profile.unknownBirthTime,
          aspectLines: true,
          crossRingAspects: true
        }
      });
      if (!titleInput.value || titleInput.value === "Daily Space Weather Dispatch") {
        titleInput.value = `Targeted Space Weather Reading • ${profile.displayName}`;
      }
      const focusLine = profile.privateNotes
        ? `Target: ${profile.displayName} (${profile.birthDate}${profile.unknownBirthTime ? ", time unknown" : ` ${profile.birthTime}`}) — Focus: ${profile.privateNotes}`
        : `Target: ${profile.displayName} (${profile.birthDate}${profile.unknownBirthTime ? ", time unknown" : ` ${profile.birthTime}`})`;
      if (!noteEditor.value.includes(focusLine)) {
        noteEditor.value = noteEditor.value ? `${focusLine}\n\n${noteEditor.value}` : `${focusLine}\n`;
      }
      intakeDrawer.hidden = true;
      setStatus(`Targeted bi-wheel Space Weather reading active for ${profile.displayName}.`);
    }

    if (global.StardustNatalIntake?.mount && intakeMountEl) {
      global.StardustNatalIntake.mount(intakeMountEl, {
        vaultClient,
        onSubmitProfile: (profile) => {
          setStatus(`Computed natal profile for ${profile.displayName}. Click "Use in Private Space Weather Reading" to switch to targeted bi-wheel mode.`);
        },
        onApplyToPrivateSpaceWeather: applyTargetedNatalReading
      });
    }

    if (toggleIntakeBtn && intakeDrawer) {
      toggleIntakeBtn.addEventListener("click", () => {
        intakeDrawer.hidden = !intakeDrawer.hidden;
      });
    }

    function renderCheckpointList() {
      const list = controller.listCheckpoints();
      checkpointCountEl.textContent = `${list.length} Checkpoint${list.length === 1 ? "" : "s"}`;
      if (list.length === 0) {
        checkpointListHost.innerHTML = `<p class="cd-muted">No Save State checkpoints captured yet. Adjust toggles or zoom and click <strong>Save State</strong>.</p>`;
        return;
      }
      checkpointListHost.innerHTML = list.map((cp, i) => `
        <div class="cd-cp-item">
          <div class="cd-cp-item-top">
            <strong>#${i + 1} • ${escapeHtml(cp.checkpointId)}</strong>
            <span>${escapeHtml(cp.mode)}</span>
          </div>
          <div class="cd-cp-sub">${escapeHtml(cp.filterSummary)}</div>
          <div class="cd-cp-note-preview">${escapeHtml(cp.readingNoteMarkdown || "(No note)")}</div>
        </div>
      `).join("");
    }

    modeSelect.addEventListener("change", () => {
      const m = modeSelect.value;
      controller.setState({
        mode: m,
        layers: {
          innerNatalRing: m === "bi_wheel" || m === "natal",
          outerTransitRing: m !== "natal",
          crossRingAspects: m === "bi_wheel"
        }
      });
      setStatus(`Chart mode switched to ${m}.`);
    });

    presetSelect.addEventListener("change", () => {
      if (!presetSelect.value) return;
      controller.applyPreset(presetSelect.value);
      setStatus(`Applied preset: ${presetSelect.options[presetSelect.selectedIndex].text}.`);
    });

    hostElement.querySelector("#cdSavePresetBtn").addEventListener("click", () => {
      const id = `custom_${Date.now()}`;
      controller.saveCustomPreset(id, `Preset ${new Date().toLocaleTimeString()}`);
      setStatus(`Saved custom preset (${id}).`);
    });

    hostElement.querySelector("#cdSaveDefaultBtn").addEventListener("click", () => {
      controller.saveAsMyDefault();
      setStatus("Saved current chart settings as personal default.");
    });

    toggleControlsBtn.addEventListener("click", () => {
      const isHidden = controlsDrawer.hasAttribute("hidden");
      if (isHidden) {
        controlsDrawer.removeAttribute("hidden");
        controller.setHiddenControls([]);
      } else {
        controlsDrawer.setAttribute("hidden", "");
        controller.setHiddenControls(["bodyChips", "aspectChips"]);
      }
    });

    if (unlockBtn && vaultClient) {
      unlockBtn.addEventListener("click", async () => {
        try {
          await vaultClient.unlock(passphraseInput.value);
          const profiles = await vaultClient.listProfiles();
          profileSelect.innerHTML = `<option value="">No Natal Profile</option>` + profiles.map(p =>
            `<option value="${escapeHtml(p.profileId)}">${escapeHtml(p.displayName || p.profileId)}</option>`
          ).join("");
          profileSelect.dataset.loadedProfiles = JSON.stringify(profiles);
          setStatus(`Vault unlocked (${profiles.length} encrypted profile(s) decrypted in memory).`);
        } catch (err) {
          setStatus(`Vault unlock failed: ${err.message}`);
        }
      });

      profileSelect.addEventListener("change", () => {
        try {
          const list = JSON.parse(profileSelect.dataset.loadedProfiles || "[]");
          activeNatalProfile = list.find(p => p.profileId === profileSelect.value) || null;
          controller.setState({ natalProfileId: activeNatalProfile ? activeNatalProfile.profileId : null });
          setStatus(activeNatalProfile
            ? `Loaded natal profile: ${activeNatalProfile.displayName}`
            : "Cleared active natal profile.");
        } catch (_) {}
      });
    }

    saveCheckpointBtn.addEventListener("click", async () => {
      const cp = await controller.captureSaveStateCheckpoint(noteEditor.value, wheel.serializeSvg());
      renderCheckpointList();
      setStatus(`Captured immutable checkpoint ${cp.checkpointId}.`);
    });

    function renderPopoutPreview() {
      const list = controller.listCheckpoints();
      const baseCheckpoints = list.length > 0
        ? list
        : [{
            checkpointId: "live_draft",
            filterSummary: "Current Live Chart",
            wheelSvgSerialized: wheel.serializeSvg(),
            exposedBodiesTable: controller.getExposedBodiesTable(),
            readingNoteMarkdown: noteEditor.value
          }];

      popoutBody.innerHTML = baseCheckpoints.map((cp, idx) => {
        const tbl = global.StardustChartState.renderExposedBodiesTableHtml(cp.exposedBodiesTable || []);
        return `
          <div class="cd-popout-row">
            <div class="cd-popout-wheel">${cp.wheelSvgSerialized || ""}</div>
            <div class="cd-popout-side">
              <h4>Beat ${idx + 1} • ${escapeHtml(cp.filterSummary || "")}</h4>
              <div class="cd-popout-editable" contenteditable="true" spellcheck="true">${escapeHtml(cp.readingNoteMarkdown || "")}</div>
              <div style="margin-top: 10px;">${tbl}</div>
            </div>
          </div>
        `;
      }).join("");

      popoutModal.hidden = false;
      try {
        if (!popoutWindow || popoutWindow.closed) {
          popoutWindow = global.open("", "StardustReadingPreview", "width=1100,height=780");
        }
        if (popoutWindow && popoutWindow.document) {
          popoutWindow.document.open();
          popoutWindow.document.write(`
            <!DOCTYPE html><html><head><title>${escapeHtml(titleInput.value || "Reading Preview")}</title>
            <style>body{background:#080514;color:#f4f1ea;font-family:sans-serif;padding:20px;} .beat{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:24px;border:1px solid #332957;padding:14px;border-radius:12px;} table{width:100%;border-collapse:collapse;font-size:12px;} th,td{border-bottom:1px solid #241d3d;padding:5px;text-align:left;}</style>
            </head><body><h1>${escapeHtml(titleInput.value || "Reading Preview")}</h1>${
              baseCheckpoints.map((cp, idx) => `
                <div class="beat">
                  <div>${cp.wheelSvgSerialized || ""}</div>
                  <div>
                    <h3>Beat ${idx + 1}</h3>
                    <div contenteditable="true" spellcheck="true">${escapeHtml(cp.readingNoteMarkdown || "")}</div>
                    ${global.StardustChartState.renderExposedBodiesTableHtml(cp.exposedBodiesTable || [])}
                  </div>
                </div>
              `).join("")
            }</body></html>
          `);
          popoutWindow.document.close();
        }
      } catch (_) {}
    }

    previewPopoutBtn.addEventListener("click", renderPopoutPreview);
    closePopoutBtn.addEventListener("click", () => {
      popoutModal.hidden = true;
    });

    publishSiteBtn.addEventListener("click", async () => {
      const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(dateInput.value) ? dateInput.value : todayUtcKey();
      let checkpoints = controller.listCheckpoints();
      if (checkpoints.length === 0) {
        const single = await controller.captureSaveStateCheckpoint(noteEditor.value, wheel.serializeSvg());
        checkpoints = [single];
        renderCheckpointList();
      }

      const publishedDoc = {
        dateKey,
        publishedAtIso: new Date().toISOString(),
        author: "Janie Kaminski",
        title: (titleInput.value || `Daily Space Weather — ${dateKey}`).trim(),
        summary: (noteEditor.value || "").trim().slice(0, 220),
        checkpoints: checkpoints.map((cp, idx) => ({
          checkpointId: cp.checkpointId,
          orderIndex: idx + 1,
          filterSummary: cp.filterSummary,
          wheelSvgSerialized: cp.wheelSvgSerialized,
          exposedBodiesTable: cp.exposedBodiesTable,
          readingNoteHtml: `<p>${escapeHtml(cp.readingNoteMarkdown || "")}</p>`
        }))
      };

      try {
        global.localStorage?.setItem("stardust_spaceweather_latest_v1", JSON.stringify(publishedDoc));
        global.localStorage?.setItem(`stardust_spaceweather_day_${dateKey}`, JSON.stringify(publishedDoc));
      } catch (_) {}

      try {
        await fetch(`/api/spaceweather/day/${encodeURIComponent(dateKey)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(publishedDoc)
        });
      } catch (_) {}

      setStatus(`Published Space Weather report for ${dateKey} (${publishedDoc.checkpoints.length} checkpoint(s)).`);
    });

    renderCheckpointList();

    return {
      controller,
      wheel,
      vaultClient,
      applyTargetedNatalReading,
      publishNow: () => publishSiteBtn.click()
    };
  }

  global.StardustCreativeDeskAstro = {
    version: "1.1.0",
    mount: mountCreativeDeskAstro
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.StardustCreativeDeskAstro;
  }
})(typeof window !== "undefined" ? window : globalThis);
