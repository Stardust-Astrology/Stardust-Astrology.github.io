/**
 * STARDUST ASTROLOGY — SVG Zodiac Wheel Renderer (T-02)
 * Pure vector SVG renderer supporting space_weather, natal, and bi_wheel modes,
 * zoom (0.5x–4.0x) + pan + reset/fit controls, <4° cluster leader lines,
 * interactive element selection/toggles, and empty-state fallback.
 */
(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 4.0;
  const VIEWBOX_SIZE = 800;
  const CX = 400;
  const CY = 400;

  const ZODIAC_SIGNS = [
    { id: "aries", name: "Aries", glyph: "♈", startDeg: 0, element: "fire" },
    { id: "taurus", name: "Taurus", glyph: "♉", startDeg: 30, element: "earth" },
    { id: "gemini", name: "Gemini", glyph: "♊", startDeg: 60, element: "air" },
    { id: "cancer", name: "Cancer", glyph: "♋", startDeg: 90, element: "water" },
    { id: "leo", name: "Leo", glyph: "♌", startDeg: 120, element: "fire" },
    { id: "virgo", name: "Virgo", glyph: "♍", startDeg: 150, element: "earth" },
    { id: "libra", name: "Libra", glyph: "♎", startDeg: 180, element: "air" },
    { id: "scorpio", name: "Scorpio", glyph: "♏", startDeg: 210, element: "water" },
    { id: "sagittarius", name: "Sagittarius", glyph: "♐", startDeg: 240, element: "fire" },
    { id: "capricorn", name: "Capricorn", glyph: "♑", startDeg: 270, element: "earth" },
    { id: "aquarius", name: "Aquarius", glyph: "♒", startDeg: 300, element: "air" },
    { id: "pisces", name: "Pisces", glyph: "♓", startDeg: 330, element: "water" }
  ];

  const ASPECT_COLORS = {
    conjunction: "#f5d27a",
    sextile: "#58d6c8",
    square: "#ff6b7a",
    trine: "#64d2ff",
    opposition: "#c792ff",
    quincunx: "#ffa94d",
    semisextile: "#94a3b8",
    quintile: "#e879f9"
  };

  function svgEl(tag, attrs = {}, textContent = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) {
        el.setAttribute(k, String(v));
      }
    }
    if (textContent !== null && textContent !== undefined) {
      el.textContent = String(textContent);
    }
    return el;
  }

  function clampZoom(z) {
    const num = Number(z);
    if (!Number.isFinite(num)) return 1.0;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(num.toFixed(2))));
  }

  function normalizeDeg(deg) {
    const n = Number(deg);
    if (!Number.isFinite(n)) return 0;
    return ((n % 360) + 360) % 360;
  }

  function angularSignedDelta(a, b) {
    let d = normalizeDeg(a) - normalizeDeg(b);
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  }

  // Ecliptic longitude 0° Aries placed on left (180° SVG angle) progressing counter-clockwise
  function lonToPoint(lonDeg, radius) {
    const svgAngleDeg = 180 - normalizeDeg(lonDeg);
    const rad = (svgAngleDeg * Math.PI) / 180;
    return {
      x: Number((CX + radius * Math.cos(rad)).toFixed(2)),
      y: Number((CY - radius * Math.sin(rad)).toFixed(2)),
      angleDeg: svgAngleDeg
    };
  }

  function polarPoint(radius, svgAngleDeg) {
    const rad = (svgAngleDeg * Math.PI) / 180;
    return {
      x: Number((CX + radius * Math.cos(rad)).toFixed(2)),
      y: Number((CY - radius * Math.sin(rad)).toFixed(2))
    };
  }

  function buildAnnularSectorPath(rOuter, rInner, startLon, endLon) {
    const a1 = 180 - normalizeDeg(startLon);
    const a2 = 180 - normalizeDeg(endLon);
    const p1 = polarPoint(rOuter, a1);
    const p2 = polarPoint(rOuter, a2);
    const p3 = polarPoint(rInner, a2);
    const p4 = polarPoint(rInner, a1);
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y}`,
      "Z"
    ].join(" ");
  }

  function spreadClusters(bodies, minSepDeg = 4.0) {
    if (!Array.isArray(bodies) || bodies.length === 0) return [];
    const items = bodies.map((b, idx) => ({
      ...b,
      _origIdx: idx,
      longitude: normalizeDeg(b.longitude),
      displayLon: normalizeDeg(b.longitude),
      clustered: false
    }));

    const sorted = [...items].sort((a, b) => a.longitude - b.longitude);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < sorted.length; i++) {
        const cur = sorted[i];
        const prev = sorted[(i - 1 + sorted.length) % sorted.length];
        if (i === 0 && sorted.length === 1) continue;
        const rawGap = Math.abs(angularSignedDelta(cur.longitude, prev.longitude));
        if (rawGap < minSepDeg) {
          cur.clustered = true;
          prev.clustered = true;
          const curGap = angularSignedDelta(cur.displayLon, prev.displayLon);
          if (Math.abs(curGap) < minSepDeg) {
            const push = (minSepDeg - Math.abs(curGap)) * 0.65;
            const dir = curGap >= 0 ? 1 : -1;
            cur.displayLon = normalizeDeg(cur.displayLon + dir * push);
            prev.displayLon = normalizeDeg(prev.displayLon - dir * push * 0.5);
          }
        }
      }
    }
    return items;
  }

  function createZodiacWheel(container, initialOptions = {}) {
    if (!container) {
      throw new Error("createZodiacWheel requires a DOM container element");
    }

    const uid = `wheel_${Math.random().toString(36).slice(2, 8)}`;

    const state = {
      mode: initialOptions.mode || "space_weather",
      viewport: {
        zoom: clampZoom(initialOptions.viewport?.zoom ?? 1.0),
        panX: Number(initialOptions.viewport?.panX ?? 0) || 0,
        panY: Number(initialOptions.viewport?.panY ?? 0) || 0
      },
      layers: {
        innerNatalRing: initialOptions.layers?.innerNatalRing ?? false,
        outerTransitRing: initialOptions.layers?.outerTransitRing ?? true,
        houseCusps: initialOptions.layers?.houseCusps ?? false,
        degreeLabels: initialOptions.layers?.degreeLabels ?? true,
        aspectLines: initialOptions.layers?.aspectLines ?? true,
        crossRingAspects: initialOptions.layers?.crossRingAspects ?? true,
        patternHighlights: initialOptions.layers?.patternHighlights ?? true
      },
      chartData: initialOptions.chartData || null,
      selectedBodyId: null,
      onSelectBody: typeof initialOptions.onSelectBody === "function" ? initialOptions.onSelectBody : null,
      onViewportChange: typeof initialOptions.onViewportChange === "function" ? initialOptions.onViewportChange : null
    };

    container.innerHTML = "";
    container.classList.add("stardust-wheel-host");

    const wrapper = document.createElement("div");
    wrapper.className = "stardust-wheel-frame";

    const toolbar = document.createElement("div");
    toolbar.className = "stardust-wheel-toolbar";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "Zodiac Wheel Zoom and Pan Controls");

    const zoomOutBtn = document.createElement("button");
    zoomOutBtn.type = "button";
    zoomOutBtn.className = "wheel-ctrl-btn";
    zoomOutBtn.dataset.action = "zoom-out";
    zoomOutBtn.title = "Zoom Out";
    zoomOutBtn.textContent = "−";

    const zoomResetBtn = document.createElement("button");
    zoomResetBtn.type = "button";
    zoomResetBtn.className = "wheel-ctrl-btn";
    zoomResetBtn.dataset.action = "reset";
    zoomResetBtn.title = "Reset Zoom (100%) & Pan";
    zoomResetBtn.textContent = "100%";

    const zoomInBtn = document.createElement("button");
    zoomInBtn.type = "button";
    zoomInBtn.className = "wheel-ctrl-btn";
    zoomInBtn.dataset.action = "zoom-in";
    zoomInBtn.title = "Zoom In";
    zoomInBtn.textContent = "+";

    const fitBtn = document.createElement("button");
    fitBtn.type = "button";
    fitBtn.className = "wheel-ctrl-btn";
    fitBtn.dataset.action = "fit";
    fitBtn.title = "Fit Wheel to Viewport";
    fitBtn.textContent = "Fit";

    const zoomReadout = document.createElement("span");
    zoomReadout.className = "wheel-zoom-readout";
    zoomReadout.textContent = `${Math.round(state.viewport.zoom * 100)}%`;

    toolbar.append(zoomOutBtn, zoomResetBtn, zoomInBtn, fitBtn, zoomReadout);

    const canvasWrap = document.createElement("div");
    canvasWrap.className = "stardust-wheel-canvas-wrap";

    const svg = svgEl("svg", {
      class: "stardust-zodiac-svg",
      viewBox: `0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`,
      width: "100%",
      height: "100%",
      preserveAspectRatio: "xMidYMid meet",
      role: "img",
      "aria-label": "Stardust Zodiac Wheel"
    });

    const defs = svgEl("defs");

    const nebulaGrad = svgEl("radialGradient", { id: `${uid}_nebula`, cx: "50%", cy: "50%", r: "52%" });
    nebulaGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#1f1242", "stop-opacity": "0.95" }));
    nebulaGrad.appendChild(svgEl("stop", { offset: "62%", "stop-color": "#0d081f", "stop-opacity": "0.98" }));
    nebulaGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#06040e", "stop-opacity": "1" }));
    defs.appendChild(nebulaGrad);

    const coreGrad = svgEl("radialGradient", { id: `${uid}_core`, cx: "50%", cy: "50%", r: "50%" });
    coreGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#2a185c", "stop-opacity": "0.7" }));
    coreGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#080514", "stop-opacity": "0.92" }));
    defs.appendChild(coreGrad);

    const glowFilter = svgEl("filter", { id: `${uid}_glow`, x: "-25%", y: "-25%", width: "150%", height: "150%" });
    glowFilter.appendChild(svgEl("feGaussianBlur", { stdDeviation: "2.6", result: "blur" }));
    const merge = svgEl("feMerge");
    merge.appendChild(svgEl("feMergeNode", { in: "blur" }));
    merge.appendChild(svgEl("feMergeNode", { in: "SourceGraphic" }));
    glowFilter.appendChild(merge);
    defs.appendChild(glowFilter);

    svg.appendChild(defs);

    const viewportGroup = svgEl("g", { class: "wheel-viewport-group" });
    const baseRingGroup = svgEl("g", { class: "wheel-base-rings" });
    const houseGroup = svgEl("g", { class: "wheel-house-cusps" });
    const aspectGroup = svgEl("g", { class: "wheel-aspect-chords" });
    const bodyGroup = svgEl("g", { class: "wheel-bodies-layer" });

    viewportGroup.append(baseRingGroup, houseGroup, aspectGroup, bodyGroup);
    svg.appendChild(viewportGroup);

    const emptyOverlay = document.createElement("div");
    emptyOverlay.className = "stardust-wheel-empty";
    emptyOverlay.hidden = true;
    emptyOverlay.innerHTML = `
      <div class="wheel-empty-card">
        <div class="wheel-empty-glyph">✦</div>
        <p class="wheel-empty-title">No Celestial Bodies Selected</p>
        <p class="wheel-empty-sub">Enable one or more bodies in the chart controls to render placements and aspects.</p>
      </div>
    `;

    canvasWrap.append(svg, emptyOverlay);
    wrapper.append(toolbar, canvasWrap);
    container.appendChild(wrapper);

    function applyTransform() {
      const z = state.viewport.zoom;
      const px = state.viewport.panX;
      const py = state.viewport.panY;
      const tx = CX * (1 - z) + px;
      const ty = CY * (1 - z) + py;
      viewportGroup.setAttribute("transform", `translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${z.toFixed(3)})`);
      zoomReadout.textContent = `${Math.round(z * 100)}%`;
      if (state.onViewportChange) {
        state.onViewportChange({ ...state.viewport });
      }
    }

    function setZoom(nextZoom, anchorX, anchorY) {
      const prevZoom = state.viewport.zoom;
      const targetZoom = clampZoom(nextZoom);
      if (typeof anchorX === "number" && typeof anchorY === "number" && prevZoom !== targetZoom) {
        const ratio = targetZoom / prevZoom;
        state.viewport.panX = Number((state.viewport.panX * ratio + (1 - ratio) * (anchorX - CX)).toFixed(2));
        state.viewport.panY = Number((state.viewport.panY * ratio + (1 - ratio) * (anchorY - CY)).toFixed(2));
      }
      state.viewport.zoom = targetZoom;
      applyTransform();
    }

    function resetViewport() {
      state.viewport.zoom = 1.0;
      state.viewport.panX = 0;
      state.viewport.panY = 0;
      applyTransform();
    }

    zoomInBtn.addEventListener("click", () => setZoom(state.viewport.zoom + 0.25));
    zoomOutBtn.addEventListener("click", () => setZoom(state.viewport.zoom - 0.25));
    zoomResetBtn.addEventListener("click", resetViewport);
    fitBtn.addEventListener("click", resetViewport);

    canvasWrap.addEventListener("wheel", (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom(state.viewport.zoom + delta);
    }, { passive: false });

    const activePointers = new Map();
    let dragStart = null;
    let pinchStartDist = null;
    let pinchStartZoom = 1.0;

    canvasWrap.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".wheel-ctrl-btn")) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvasWrap.setPointerCapture(e.pointerId);

      if (activePointers.size === 1) {
        dragStart = {
          x: e.clientX,
          y: e.clientY,
          panX: state.viewport.panX,
          panY: state.viewport.panY
        };
      } else if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        pinchStartZoom = state.viewport.zoom;
        dragStart = null;
      }
    });

    canvasWrap.addEventListener("pointermove", (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2 && pinchStartDist) {
        const pts = [...activePointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || pinchStartDist;
        setZoom(pinchStartZoom * (dist / pinchStartDist));
        return;
      }

      if (dragStart && activePointers.size === 1) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        state.viewport.panX = Number((dragStart.panX + dx).toFixed(2));
        state.viewport.panY = Number((dragStart.panY + dy).toFixed(2));
        applyTransform();
      }
    });

    function releasePointer(e) {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        pinchStartDist = null;
      }
      if (activePointers.size === 0) {
        dragStart = null;
      }
    }

    canvasWrap.addEventListener("pointerup", releasePointer);
    canvasWrap.addEventListener("pointercancel", releasePointer);

    function renderBaseRings() {
      baseRingGroup.innerHTML = "";
      const rOuter = 372;
      const rZodiacInner = 316;
      const rTransitOuter = 310;
      const rNatalOuter = 236;
      const rAspectInner = 184;

      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rOuter + 6,
        fill: `url(#${uid}_nebula)`
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rAspectInner,
        fill: `url(#${uid}_core)`
      }));

      ZODIAC_SIGNS.forEach((sign, idx) => {
        const startLon = idx * 30;
        const midLon = startLon + 15;
        const sectorPath = buildAnnularSectorPath(rOuter, rZodiacInner, startLon, startLon + 30);
        baseRingGroup.appendChild(svgEl("path", {
          d: sectorPath,
          class: `zodiac-sector-fill element-sector-${sign.element}`
        }));

        const pOuterStart = lonToPoint(startLon, rOuter);
        const pInnerStart = lonToPoint(startLon, rAspectInner);
        const pGlyph = lonToPoint(midLon, (rOuter + rZodiacInner) / 2);

        baseRingGroup.appendChild(svgEl("line", {
          x1: pInnerStart.x, y1: pInnerStart.y,
          x2: pOuterStart.x, y2: pOuterStart.y,
          class: "zodiac-sign-divider"
        }));

        const glyphEl = svgEl("text", {
          x: pGlyph.x,
          y: pGlyph.y,
          class: `zodiac-sign-glyph element-${sign.element}`,
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, sign.glyph);
        glyphEl.setAttribute("transform", `rotate(${(90 - (180 - midLon)).toFixed(1)}, ${pGlyph.x}, ${pGlyph.y})`);
        baseRingGroup.appendChild(glyphEl);

        for (let d = 1; d < 30; d += 1) {
          const degLon = startLon + d;
          const isMajor = d % 15 === 0;
          const isFive = d % 5 === 0;
          if (!state.layers.degreeLabels && !isFive) continue;
          const tickLen = isMajor ? 10 : isFive ? 6 : 3;
          const t1 = lonToPoint(degLon, rZodiacInner);
          const t2 = lonToPoint(degLon, rZodiacInner - tickLen);
          baseRingGroup.appendChild(svgEl("line", {
            x1: t1.x, y1: t1.y, x2: t2.x, y2: t2.y,
            class: isMajor ? "zodiac-degree-tick-major" : isFive ? "zodiac-degree-tick-mid" : "zodiac-degree-tick"
          }));
        }
      });

      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rOuter,
        class: "zodiac-ring-outer"
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rZodiacInner,
        class: "zodiac-ring-zodiac-inner"
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rZodiacInner - 11,
        class: "zodiac-ring-degree-track"
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rTransitOuter,
        class: "zodiac-ring-transit"
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rNatalOuter,
        class: "zodiac-ring-natal"
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: rAspectInner,
        class: "zodiac-ring-aspect-core"
      }));

      baseRingGroup.appendChild(svgEl("line", {
        x1: CX - 16, y1: CY, x2: CX + 16, y2: CY,
        class: "zodiac-center-crosshair"
      }));
      baseRingGroup.appendChild(svgEl("line", {
        x1: CX, y1: CY - 16, x2: CX, y2: CY + 16,
        class: "zodiac-center-crosshair"
      }));
      baseRingGroup.appendChild(svgEl("circle", {
        cx: CX, cy: CY, r: 5,
        class: "zodiac-center-hub"
      }));
    }

    function renderHouses(chartData) {
      houseGroup.innerHTML = "";
      const cusps = chartData?.transit?.houses?.cusps || chartData?.natal?.houses?.cusps || [];
      if (!state.layers.houseCusps || !Array.isArray(cusps) || cusps.length === 0) return;

      cusps.forEach((c, i) => {
        const pInner = lonToPoint(c.longitude, 120);
        const pOuter = lonToPoint(c.longitude, 310);
        const isAngle = i === 0 || i === 3 || i === 6 || i === 9;
        houseGroup.appendChild(svgEl("line", {
          x1: pInner.x, y1: pInner.y,
          x2: pOuter.x, y2: pOuter.y,
          class: isAngle ? "zodiac-angle-line" : "zodiac-cusp-line"
        }));
      });
    }

    function getPlacedRingMap(bodies, ringRadius, labelRadius, minSepDeg = 4.0) {
      const placed = spreadClusters(bodies, minSepDeg);
      const map = new Map();
      for (const b of placed) {
        const dispPt = lonToPoint(b.displayLon, labelRadius);
        const actualPt = lonToPoint(b.longitude, ringRadius);
        map.set(b.bodyId, {
          ...b,
          actualPt,
          dispPt
        });
      }
      return map;
    }

    function renderAspects(chartData, transitMap, natalMap) {
      aspectGroup.innerHTML = "";
      if (!state.layers.aspectLines || !chartData) return;

      const badgeRadius = 14;
      const allAspects = [];

      if (state.layers.outerTransitRing && Array.isArray(chartData.aspects?.transit)) {
        for (const asp of chartData.aspects.transit) {
          const a = transitMap.get(asp.sourceBodyId);
          const b = transitMap.get(asp.targetBodyId);
          if (a && b) {
            allAspects.push({
              ...asp,
              c1: a.dispPt,
              c2: b.dispPt,
              r1: badgeRadius,
              r2: badgeRadius
            });
          }
        }
      }

      if (state.mode === "bi_wheel" && state.layers.crossRingAspects && Array.isArray(chartData.aspects?.crossRing)) {
        for (const asp of chartData.aspects.crossRing) {
          const a = natalMap.get(asp.sourceBodyId);
          const b = transitMap.get(asp.targetBodyId);
          if (a && b) {
            allAspects.push({
              ...asp,
              c1: a.dispPt,
              c2: b.dispPt,
              r1: badgeRadius,
              r2: badgeRadius
            });
          }
        }
      }

      for (const chord of allAspects) {
        const dx = chord.c2.x - chord.c1.x;
        const dy = chord.c2.y - chord.c1.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= chord.r1 + chord.r2) continue;

        const ux = dx / dist;
        const uy = dy / dist;
        const startX = Number((chord.c1.x + ux * chord.r1).toFixed(2));
        const startY = Number((chord.c1.y + uy * chord.r1).toFixed(2));
        const endX = Number((chord.c2.x - ux * chord.r2).toFixed(2));
        const endY = Number((chord.c2.y - uy * chord.r2).toFixed(2));

        const strokeColor = ASPECT_COLORS[chord.aspectId] || "#9e7bff";
        const isHighlighted = state.selectedBodyId &&
          (chord.sourceBodyId === state.selectedBodyId || chord.targetBodyId === state.selectedBodyId);

        const attrs = {
          x1: startX, y1: startY,
          x2: endX, y2: endY,
          stroke: strokeColor,
          "stroke-width": isHighlighted ? "2.6" : "1.35",
          "stroke-opacity": state.selectedBodyId ? (isHighlighted ? "0.96" : "0.18") : "0.65",
          class: `zodiac-aspect-chord aspect-${chord.aspectId}`
        };
        if (isHighlighted) {
          attrs.filter = `url(#${uid}_glow)`;
        }
        aspectGroup.appendChild(svgEl("line", attrs));
      }
    }

    function renderBodyRing(placedList, ringName) {
      placedList.forEach((b) => {
        const { actualPt, dispPt } = b;
        const isSelected = state.selectedBodyId === b.bodyId;

        const g = svgEl("g", {
          class: `zodiac-body-node ring-${ringName}${isSelected ? " is-selected" : ""}`,
          "data-body-id": b.bodyId,
          "data-ring": ringName,
          tabindex: "0",
          role: "button",
          "aria-label": `${b.name} ${b.formattedPosition || ""}`
        });

        if (b.clustered || Math.abs(angularSignedDelta(b.displayLon, b.longitude)) > 0.25) {
          g.appendChild(svgEl("line", {
            x1: actualPt.x, y1: actualPt.y,
            x2: dispPt.x, y2: dispPt.y,
            class: "zodiac-leader-line"
          }));
        }

        g.appendChild(svgEl("circle", {
          cx: actualPt.x, cy: actualPt.y, r: 4.5,
          class: "zodiac-body-pip"
        }));

        const badgeAttrs = {
          cx: dispPt.x, cy: dispPt.y, r: isSelected ? 16 : 14,
          class: "zodiac-body-badge"
        };
        if (isSelected) {
          badgeAttrs.filter = `url(#${uid}_glow)`;
        }
        g.appendChild(svgEl("circle", badgeAttrs));

        g.appendChild(svgEl("text", {
          x: dispPt.x, y: dispPt.y,
          class: "zodiac-body-glyph",
          "text-anchor": "middle",
          "dominant-baseline": "central"
        }, b.glyph || "✦"));

        if (state.layers.degreeLabels) {
          const degPt = lonToPoint(b.displayLon, (ringName === "transit" ? 274 : (state.mode === "bi_wheel" ? 204 : 266)) + (ringName === "transit" ? 23 : -23));
          const shortDeg = `${b.degree}°${b.retrograde ? "R" : ""}`;
          g.appendChild(svgEl("text", {
            x: degPt.x, y: degPt.y,
            class: "zodiac-body-deg",
            "text-anchor": "middle",
            "dominant-baseline": "central"
          }, shortDeg));
        }

        const handleSelect = () => {
          state.selectedBodyId = state.selectedBodyId === b.bodyId ? null : b.bodyId;
          render();
          if (state.onSelectBody) {
            state.onSelectBody(state.selectedBodyId ? b : null);
          }
        };

        g.addEventListener("click", handleSelect);
        g.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            handleSelect();
          }
        });

        bodyGroup.appendChild(g);
      });
    }

    function render() {
      renderBaseRings();
      renderHouses(state.chartData);
      bodyGroup.innerHTML = "";

      const transitBodies = state.layers.outerTransitRing ? (state.chartData?.transit?.bodies || []) : [];
      const natalBodies = (state.mode === "bi_wheel" || state.mode === "natal" || state.layers.innerNatalRing)
        ? (state.chartData?.natal?.bodies || [])
        : [];

      const totalBodies = transitBodies.length + natalBodies.length;
      if (totalBodies === 0) {
        aspectGroup.innerHTML = "";
        emptyOverlay.hidden = false;
        applyTransform();
        return;
      }

      emptyOverlay.hidden = true;

      const transitMap = transitBodies.length > 0
        ? getPlacedRingMap(transitBodies, 304, 274, 4.0)
        : new Map();

      const natRingR = state.mode === "bi_wheel" ? 232 : 296;
      const natLabelR = state.mode === "bi_wheel" ? 204 : 266;
      const natalMap = natalBodies.length > 0
        ? getPlacedRingMap(natalBodies, natRingR, natLabelR, 4.0)
        : new Map();

      renderAspects(state.chartData, transitMap, natalMap);

      if (transitBodies.length > 0) {
        renderBodyRing([...transitMap.values()], "transit");
      }
      if (natalBodies.length > 0) {
        renderBodyRing([...natalMap.values()], "natal");
      }

      applyTransform();
    }

    function update(nextOptions = {}) {
      if (nextOptions.mode) state.mode = nextOptions.mode;
      if (nextOptions.chartData !== undefined) state.chartData = nextOptions.chartData;
      if (nextOptions.layers) {
        state.layers = { ...state.layers, ...nextOptions.layers };
      }
      if (nextOptions.viewport) {
        state.viewport = {
          zoom: nextOptions.viewport.zoom !== undefined ? clampZoom(nextOptions.viewport.zoom) : state.viewport.zoom,
          panX: nextOptions.viewport.panX !== undefined ? Number(nextOptions.viewport.panX) || 0 : state.viewport.panX,
          panY: nextOptions.viewport.panY !== undefined ? Number(nextOptions.viewport.panY) || 0 : state.viewport.panY
        };
      }
      render();
    }

    function serializeSvg() {
      const clone = svg.cloneNode(true);
      clone.setAttribute("xmlns", SVG_NS);
      return new XMLSerializer().serializeToString(clone);
    }

    render();

    return {
      update,
      setZoom,
      resetViewport,
      serializeSvg,
      getState: () => ({
        mode: state.mode,
        viewport: { ...state.viewport },
        layers: { ...state.layers },
        selectedBodyId: state.selectedBodyId
      })
    };
  }

  const ZodiacWheel = {
    version: "1.2.0",
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    zodiacSigns: ZODIAC_SIGNS,
    aspectColors: ASPECT_COLORS,
    create: createZodiacWheel
  };

  global.StardustZodiacWheel = ZodiacWheel;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = ZodiacWheel;
  }
})(typeof window !== "undefined" ? window : globalThis);
