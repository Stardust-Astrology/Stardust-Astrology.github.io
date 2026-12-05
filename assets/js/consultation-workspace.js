/**
 * STARDUST ASTROLOGY — Consultation Workspace & Client Handoff Controller
 * Dedicated creator/consultation workspace for Janie to:
 *   1. Unlock STARDUST_VAULT and pick a saved client/subject profile (or jump straight to Natal Intake).
 *   2. Browse and toggle placements grouped logically across Luminaries & Personal, Social & Outer,
 *      Lunar Nodes & Chiron, Major Asteroids & Goddesses, Centaurs & Minor Bodies, and
 *      Angles, Lots & Reference Points across space_weather, natal, and bi_wheel modes.
 *   3. Capture checkpoints, write notes, and export a clean consultation summary / mailto draft
 *      in a couple of clicks without mixing into public navigation.
 */
(function (global) {
  "use strict";

  const PLACEMENT_GROUPS = [
    {
      id: "luminaries_personal",
      label: "Luminaries & Personal",
      bodies: [
        ["sun", "Sun ☉"],
        ["moon", "Moon ☽"],
        ["mercury", "Mercury ☿"],
        ["venus", "Venus ♀"],
        ["mars", "Mars ♂"]
      ]
    },
    {
      id: "social_outer",
      label: "Social & Outer",
      bodies: [
        ["jupiter", "Jupiter ♃"],
        ["saturn", "Saturn ♄"],
        ["uranus", "Uranus ♅"],
        ["neptune", "Neptune ♆"],
        ["pluto", "Pluto ♇"]
      ]
    },
    {
      id: "nodes_chiron",
      label: "Lunar Nodes & Chiron",
      bodies: [
        ["northNode", "North Node ☊"],
        ["southNode", "South Node ☋"],
        ["chiron", "Chiron ⚷"]
      ]
    },
    {
      id: "asteroids_goddesses",
      label: "Major Asteroids & Goddesses",
      bodies: [
        ["ceres", "Ceres ⚳"],
        ["pallas", "Pallas ⚴"],
        ["juno", "Juno ⚵"],
        ["vesta", "Vesta ⚶"],
        ["hygiea", "Hygiea"],
        ["astraea", "Astraea"],
        ["juno_lilith", "Lilith (Mean/True) ⚸"]
      ]
    },
    {
      id: "centaurs_minor",
      label: "Centaurs & Minor Bodies",
      bodies: [
        ["pholus", "Pholus"],
        ["nessus", "Nessus"],
        ["chariklo", "Chariklo"],
        ["asbolus", "Asbolus"],
        ["erida", "Eris"]
      ]
    },
    {
      id: "angles_lots_points",
      label: "Angles, Lots & Reference Points",
      bodies: [
        ["ascendant", "Ascendant (ASC)"],
        ["midheaven", "Midheaven (MC)"],
        ["descendant", "Descendant (DSC)"],
        ["imumCoeli", "Imum Coeli (IC)"],
        ["partOfFortune", "Part of Fortune ⊗"],
        ["vertex", "Vertex"]
      ]
    }
  ];

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildExportText({ client, mode, title, notes, checkpoints, exposedRows }) {
    const lines = [];
    lines.push(title || "Stardust Astrology — Consultation Notes");
    lines.push(`Generated: ${new Date().toISOString()}`);
    lines.push(`Chart Mode: ${mode}`);
    if (client) {
      lines.push(`Client / Subject: ${client.displayName || "Unnamed Subject"}`);
      lines.push(`Birth Date: ${client.birthDate || "—"}`);
      lines.push(
        client.unknownBirthTime
          ? "Birth Time: Unknown (Houses Suppressed: —)"
          : `Birth Time: ${client.birthTime || "—"}`
      );
      if (client.birthPlace?.label) {
        lines.push(`Birth Place: ${client.birthPlace.label}`);
      }
      if (client.privateNotes) {
        lines.push(`Intake Notes: ${client.privateNotes}`);
      }
    } else {
      lines.push("Client / Subject: None selected (Mundane / General Sky)");
    }

    lines.push("");
    lines.push("--- Consultation Notes ---");
    lines.push((notes || "").trim() || "(No consultation notes entered.)");

    if (Array.isArray(exposedRows) && exposedRows.length > 0) {
      lines.push("");
      lines.push("--- Active Placements ---");
      for (const r of exposedRows) {
        const motion = r.retrograde ? " (R)" : "";
        const house = r.house && r.house !== "—" ? ` · House ${r.house}` : "";
        lines.push(`• ${r.name}: ${r.formattedPosition || `${r.degree}° ${r.sign || ""}`}${motion}${house}`);
      }
    }

    if (Array.isArray(checkpoints) && checkpoints.length > 0) {
      lines.push("");
      lines.push(`--- Saved Checkpoints (${checkpoints.length}) ---`);
      checkpoints.forEach((cp, i) => {
        lines.push(`[#${i + 1}] ${cp.filterSummary || cp.mode}`);
        if (cp.readingNoteMarkdown) {
          lines.push(`  Note: ${cp.readingNoteMarkdown.trim()}`);
        }
      });
    }

    return lines.join("\n");
  }

  function mountConsultationWorkspace(hostElement, options = {}) {
    if (!hostElement || !global.StardustAstroEngine || !global.StardustZodiacWheel || !global.StardustChartState) {
      return null;
    }

    const opts = options || {};
    const vaultClient = opts.vaultClient || (global.StardustNatalVault?.createClient
      ? global.StardustNatalVault.createClient()
      : null);

    let activeClient = null;
    let loadedClients = [];

    hostElement.innerHTML = `
      <div class="cs-shell">
        <div class="cs-client-bar">
          <div class="cs-client-row">
            <div class="cs-field-inline">
              <label for="csPassphrase">Vault Passphrase</label>
              <input type="password" id="csPassphrase" placeholder="Enter vault passphrase" autocomplete="off" />
            </div>
            <button type="button" class="wheel-ctrl-btn" id="csUnlockBtn">Unlock Clients</button>
            <div class="cs-field-inline">
              <label for="csClientSelect">Active Client</label>
              <select id="csClientSelect" aria-label="Select Client Profile">
                <option value="">No Client Selected (General Sky)</option>
              </select>
            </div>
            <button type="button" class="wheel-ctrl-btn" id="csToggleIntakeBtn">+ New Intake</button>
          </div>

          <div class="cs-client-row">
            <div class="cs-field-inline">
              <label for="csModeSelect">View Mode</label>
              <select id="csModeSelect">
                <option value="bi_wheel">Bi-Wheel (Natal + Space Weather)</option>
                <option value="natal">Natal Only</option>
                <option value="space_weather">Space Weather Only</option>
              </select>
            </div>
            <div class="cs-field-inline">
              <label for="csRecipientEmail">Client / Recipient Email</label>
              <input type="email" id="csRecipientEmail" placeholder="client@example.com" />
            </div>
            <button type="button" class="wheel-ctrl-btn" id="csCaptureCpBtn">Save Checkpoint</button>
            <button type="button" class="wheel-ctrl-btn" id="csCopyExportBtn">Copy Summary</button>
            <a class="wheel-ctrl-btn cs-email-link" id="csEmailDraftBtn" href="mailto:">Open Email Draft</a>
          </div>

          <div id="csClientBanner" class="cs-client-banner">No client selected. Unlock STARDUST_VAULT to pick a client profile or open + New Intake.</div>
          <div id="csStatus" class="cs-status" role="status" aria-live="polite"></div>
        </div>

        <div id="csIntakeDrawer" class="cs-intake-drawer" hidden>
          <div id="csIntakeMount"></div>
        </div>

        <div class="cs-split">
          <section class="cs-pane" aria-label="Wheel & Grouped Placements">
            <div id="csWheelHost"></div>

            <div class="cs-groups-wrap">
              <div class="cs-groups-head">
                <h3>Placements by Group</h3>
                <div class="cs-group-quick-btns">
                  <button type="button" class="wheel-ctrl-btn" data-cs-bulk="core">Core Sky</button>
                  <button type="button" class="wheel-ctrl-btn" data-cs-bulk="all">All Grouped</button>
                </div>
              </div>
              <div id="csPlacementGroups"></div>
            </div>

            <div class="cs-table-wrap">
              <h3>Active Placements Table</h3>
              <div id="csTableHost"></div>
            </div>
          </section>

          <section class="cs-pane" aria-label="Consultation Notes & Export">
            <div class="cs-field-block">
              <label for="csSessionTitle">Consultation Heading</label>
              <input type="text" id="csSessionTitle" value="Stardust Astrology — Consultation & Space Weather Notes" spellcheck="true" />
            </div>

            <div class="cs-field-block">
              <label for="csNotesArea">Session Notes &amp; Transit Takeaways (spellcheck="true")</label>
              <textarea id="csNotesArea" rows="8" spellcheck="true" placeholder="Jot observations, transits to natal placements, and follow-up takeaways..."></textarea>
            </div>

            <div class="cs-checkpoints-box">
              <h3>Checkpoints (<span id="csCpCount">0</span>)</h3>
              <div id="csCpList"></div>
            </div>

            <div class="cs-export-box">
              <div class="cs-export-head">
                <h3>Export Preview (Ready to Copy or Email)</h3>
                <button type="button" class="wheel-ctrl-btn" id="csRefreshExportBtn">Refresh Export</button>
              </div>
              <textarea id="csExportPreview" rows="10" readonly></textarea>
            </div>
          </section>
        </div>
      </div>
    `;

    const passphraseEl = hostElement.querySelector("#csPassphrase");
    const unlockBtn = hostElement.querySelector("#csUnlockBtn");
    const clientSelect = hostElement.querySelector("#csClientSelect");
    const toggleIntakeBtn = hostElement.querySelector("#csToggleIntakeBtn");
    const intakeDrawer = hostElement.querySelector("#csIntakeDrawer");
    const intakeMountEl = hostElement.querySelector("#csIntakeMount");
    const modeSelect = hostElement.querySelector("#csModeSelect");
    const recipientEmailEl = hostElement.querySelector("#csRecipientEmail");
    const captureCpBtn = hostElement.querySelector("#csCaptureCpBtn");
    const copyExportBtn = hostElement.querySelector("#csCopyExportBtn");
    const emailDraftBtn = hostElement.querySelector("#csEmailDraftBtn");
    const clientBanner = hostElement.querySelector("#csClientBanner");
    const statusEl = hostElement.querySelector("#csStatus");
    const wheelHost = hostElement.querySelector("#csWheelHost");
    const groupsHost = hostElement.querySelector("#csPlacementGroups");
    const tableHost = hostElement.querySelector("#csTableHost");
    const titleEl = hostElement.querySelector("#csSessionTitle");
    const notesEl = hostElement.querySelector("#csNotesArea");
    const cpCountEl = hostElement.querySelector("#csCpCount");
    const cpListEl = hostElement.querySelector("#csCpList");
    const refreshExportBtn = hostElement.querySelector("#csRefreshExportBtn");
    const exportPreviewEl = hostElement.querySelector("#csExportPreview");

    function setStatus(msg) {
      if (statusEl) statusEl.textContent = msg;
    }

    const wheel = global.StardustZodiacWheel.create(wheelHost, {
      mode: "bi_wheel",
      layers: {
        innerNatalRing: true,
        outerTransitRing: true,
        houseCusps: false,
        degreeLabels: true,
        aspectLines: true,
        crossRingAspects: true,
        patternHighlights: true
      }
    });

    const controller = global.StardustChartState.createController({
      timestampIso: new Date().toISOString(),
      wheel,
      tableContainer: tableHost,
      natalProfile: null
    });

    function syncExportLinks() {
      const text = buildExportText({
        client: activeClient,
        mode: modeSelect.value,
        title: titleEl.value,
        notes: notesEl.value,
        checkpoints: controller.listCheckpoints(),
        exposedRows: controller.getExposedBodiesTable()
      });
      exportPreviewEl.value = text;

      const toAddr = encodeURIComponent((recipientEmailEl.value || "").trim());
      const subj = encodeURIComponent((titleEl.value || "Stardust Astrology Consultation").trim());
      const body = encodeURIComponent(text.slice(0, 1800));
      emailDraftBtn.href = `mailto:${toAddr}?subject=${subj}&body=${body}`;
    }

    function renderClientBanner() {
      if (!activeClient) {
        clientBanner.textContent = "No client selected. Unlock STARDUST_VAULT to pick a client profile or open + New Intake.";
        return;
      }
      const timeText = activeClient.unknownBirthTime
        ? "Birth time unknown (houses suppressed: —)"
        : `Birth time: ${activeClient.birthTime || "—"}`;
      const placeText = activeClient.birthPlace?.label ? ` · ${activeClient.birthPlace.label}` : "";
      clientBanner.textContent = `Active Client: ${activeClient.displayName || "Unnamed Subject"} · Born ${activeClient.birthDate || "—"} · ${timeText}${placeText}`;
    }

    function applyModeState(modeVal) {
      const m = modeVal || "bi_wheel";
      const hasClient = Boolean(activeClient);
      const suppressHouses = Boolean(activeClient?.unknownBirthTime);
      controller.setState({
        mode: m,
        unknownBirthTime: suppressHouses,
        layers: {
          innerNatalRing: hasClient && (m === "bi_wheel" || m === "natal"),
          outerTransitRing: m !== "natal",
          houseCusps: hasClient && !suppressHouses && (m === "bi_wheel" || m === "natal"),
          crossRingAspects: hasClient && m === "bi_wheel"
        }
      });
      syncExportLinks();
    }

    function selectClient(profile) {
      activeClient = profile || null;
      if (activeClient && activeClient.displayName && titleEl.value === "Stardust Astrology — Consultation & Space Weather Notes") {
        titleEl.value = `Consultation & Space Weather — ${activeClient.displayName}`;
      }
      renderClientBanner();
      applyModeState(modeSelect.value);
    }

    function renderPlacementGroups() {
      const visibleMap = controller.getState().visibleBodies || {};
      groupsHost.innerHTML = PLACEMENT_GROUPS.map((grp) => {
        const chipsHtml = grp.bodies.map(([bodyId, label]) => {
          const checked = Boolean(visibleMap[bodyId]);
          return `
            <label class="sc-toggle-chip">
              <input type="checkbox" data-cs-body="${bodyId}" ${checked ? "checked" : ""} />
              <span>${escapeHtml(label)}</span>
            </label>
          `;
        }).join("");
        return `
          <div class="cs-group-card">
            <div class="cs-group-title">${escapeHtml(grp.label)}</div>
            <div class="sc-chips-wrap">${chipsHtml}</div>
          </div>
        `;
      }).join("");
    }

    groupsHost.addEventListener("change", (e) => {
      const input = e.target.closest("[data-cs-body]");
      if (!input) return;
      controller.toggleBody(input.dataset.csBody, input.checked);
      syncExportLinks();
    });

    hostElement.addEventListener("click", (e) => {
      const bulkBtn = e.target.closest("[data-cs-bulk]");
      if (!bulkBtn) return;
      const modeBulk = bulkBtn.dataset.csBulk;
      const allIds = PLACEMENT_GROUPS.flatMap(g => g.bodies.map(([id]) => id));
      const coreIds = new Set(["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "northNode", "southNode", "chiron"]);
      const current = controller.getState().visibleBodies || {};
      const next = { ...current };
      for (const id of allIds) {
        next[id] = modeBulk === "all" ? true : coreIds.has(id);
      }
      controller.setState({ visibleBodies: next });
      renderPlacementGroups();
      syncExportLinks();
    });

    function renderCheckpoints() {
      const list = controller.listCheckpoints();
      cpCountEl.textContent = String(list.length);
      if (list.length === 0) {
        cpListEl.innerHTML = `<p class="cs-muted">No checkpoints saved yet.</p>`;
        return;
      }
      cpListEl.innerHTML = list.map((cp, idx) => `
        <div class="cs-cp-card">
          <strong>#${idx + 1} · ${escapeHtml(cp.filterSummary || cp.mode)}</strong>
          <div class="cs-muted">${escapeHtml(cp.readingNoteMarkdown || "(No note)")}</div>
        </div>
      `).join("");
    }

    if (unlockBtn && vaultClient) {
      unlockBtn.addEventListener("click", async () => {
        try {
          await vaultClient.unlock(passphraseEl.value);
          loadedClients = await vaultClient.listProfiles();
          clientSelect.innerHTML = `<option value="">No Client Selected (General Sky)</option>` + loadedClients.map((p) =>
            `<option value="${escapeHtml(p.profileId)}">${escapeHtml(p.displayName || p.profileId)} (${escapeHtml(p.birthDate || "")})</option>`
          ).join("");
          setStatus(`Vault unlocked (${loadedClients.length} client profile(s) available).`);
          if (loadedClients.length > 0 && !activeClient) {
            clientSelect.value = loadedClients[0].profileId;
            selectClient(loadedClients[0]);
          }
        } catch (err) {
          setStatus(`Vault unlock failed: ${err.message}`);
        }
      });

      clientSelect.addEventListener("change", () => {
        const chosen = loadedClients.find((p) => p.profileId === clientSelect.value) || null;
        selectClient(chosen);
        setStatus(chosen ? `Loaded client: ${chosen.displayName}` : "Cleared active client selection.");
      });
    }

    if (global.StardustNatalIntake?.mount && intakeMountEl) {
      global.StardustNatalIntake.mount(intakeMountEl, {
        vaultClient,
        onSubmitProfile: (profile) => {
          loadedClients = [profile, ...loadedClients.filter((c) => c.displayName !== profile.displayName)];
          clientSelect.innerHTML = `<option value="">No Client Selected (General Sky)</option>` + loadedClients.map((p, i) =>
            `<option value="${escapeHtml(p.profileId || `intake_${i}`)}" ${i === 0 ? "selected" : ""}>${escapeHtml(p.displayName || "Unnamed Subject")} (${escapeHtml(p.birthDate || "")})</option>`
          ).join("");
          selectClient(profile);
          setStatus(`Computed and selected ${profile.displayName} for consultation.`);
        },
        onApplyToPrivateSpaceWeather: (profile) => {
          selectClient(profile);
          modeSelect.value = "bi_wheel";
          applyModeState("bi_wheel");
          intakeDrawer.hidden = true;
          setStatus(`Targeted bi-wheel reading active for ${profile.displayName}.`);
        }
      });
    }

    toggleIntakeBtn.addEventListener("click", () => {
      intakeDrawer.hidden = !intakeDrawer.hidden;
    });

    modeSelect.addEventListener("change", () => {
      applyModeState(modeSelect.value);
      setStatus(`Switched view mode to ${modeSelect.value}.`);
    });

    captureCpBtn.addEventListener("click", async () => {
      await controller.captureSaveStateCheckpoint(notesEl.value, wheel.serializeSvg());
      renderCheckpoints();
      syncExportLinks();
      setStatus("Saved chart checkpoint.");
    });

    refreshExportBtn.addEventListener("click", syncExportLinks);
    notesEl.addEventListener("input", syncExportLinks);
    titleEl.addEventListener("input", syncExportLinks);
    recipientEmailEl.addEventListener("input", syncExportLinks);

    copyExportBtn.addEventListener("click", async () => {
      syncExportLinks();
      const text = exportPreviewEl.value;
      try {
        if (global.navigator?.clipboard?.writeText) {
          await global.navigator.clipboard.writeText(text);
          setStatus("Copied consultation summary to clipboard.");
          return;
        }
      } catch (_) {}
      exportPreviewEl.select();
      setStatus("Selected export summary — copy with Ctrl/Cmd+C or use Open Email Draft.");
    });

    renderPlacementGroups();
    renderCheckpoints();
    syncExportLinks();

    return {
      controller,
      wheel,
      selectClient,
      getExportText: () => exportPreviewEl.value
    };
  }

  global.StardustConsultationWorkspace = {
    version: "1.1.0",
    placementGroups: PLACEMENT_GROUPS,
    mount: mountConsultationWorkspace
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.StardustConsultationWorkspace;
  }
})(typeof window !== "undefined" ? window : globalThis);
