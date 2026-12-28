(() => {
  const byId = (id) => document.getElementById(id);

  const uploadImagesBtn = byId("uploadImagesBtn");
  const uploadVideoBtn = byId("uploadVideoBtn");
  const uploadVoiceBtn = byId("uploadVoiceBtn");
  const uploadMusicBtn = byId("uploadMusicBtn");

  const imageInput = byId("imageInput");
  const videoInput = byId("videoInput");
  const mediaListEl = byId("mediaList");
  const timelineEl = byId("timeline");
  const canvas = byId("previewCanvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const playPauseBtn = byId("playPauseBtn");
  const timeDisplay = byId("timeDisplay");

  const voiceInput = byId("voiceInput");
  const voiceCard = byId("voiceCard");
  const voiceName = byId("voiceName");
  const voiceStart = byId("voiceStart");
  const voicePauseAt = byId("voicePauseAt");
  const voiceResumeAt = byId("voiceResumeAt");
  const voiceEnd = byId("voiceEnd");
  const removeVoiceBtn = byId("removeVoiceBtn");

  const musicInput = byId("musicInput");
  const musicCard = byId("musicCard");
  const musicName = byId("musicName");
  const musicVolume = byId("musicVolume");
  const musicStart = byId("musicStart");
  const musicEnd = byId("musicEnd");
  const removeMusicBtn = byId("removeMusicBtn");

  const videoTitleInput = byId("videoTitleInput");
  const titleIntroCheckbox = byId("titleIntroCheckbox");
  const exportBtn = byId("exportBtn");
  const exportProgress = byId("exportProgress");
  const exportStatus = byId("exportStatus");

  const INTRO_DURATION = 2.0;

  const TEXT_STYLES = [
    { id: "clasico", label: "1. Clásico blanco", fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: "700", fontStyle: "normal", color: "#ffffff", stroke: "#000000", bg: "rgba(0,0,0,0.45)" },
    { id: "moderno", label: "2. Moderno limpio", fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", fontWeight: "700", fontStyle: "normal", color: "#f8fafc", stroke: "#0f172a", bg: "rgba(15,23,42,0.65)" },
    { id: "cine", label: "3. Subtítulo cine", fontFamily: "Arial, Helvetica, sans-serif", fontWeight: "600", fontStyle: "normal", color: "#fef08a", stroke: "#000000", bg: "rgba(0,0,0,0.75)" },
    { id: "elegante", label: "4. Elegante cursiva", fontFamily: "'Palatino Linotype', 'Book Antiqua', Palatino, serif", fontWeight: "700", fontStyle: "italic", color: "#ffffff", stroke: "#1e1b4b", bg: "rgba(30,27,75,0.55)" },
    { id: "impacto", label: "5. Impacto fuerte", fontFamily: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif", fontWeight: "900", fontStyle: "normal", color: "#ffffff", stroke: "#000000", bg: null },
    { id: "neon-azul", label: "6. Neón cian", fontFamily: "'Trebuchet MS', sans-serif", fontWeight: "800", fontStyle: "normal", color: "#67e8f9", stroke: "#083344", bg: "rgba(8,51,68,0.65)" },
    { id: "neon-rosa", label: "7. Neón coral", fontFamily: "'Trebuchet MS', sans-serif", fontWeight: "800", fontStyle: "normal", color: "#fda4af", stroke: "#4c0519", bg: "rgba(76,5,25,0.65)" },
    { id: "editorial", label: "8. Editorial crema", fontFamily: "'Courier New', Courier, monospace", fontWeight: "700", fontStyle: "normal", color: "#fef3c7", stroke: "#292524", bg: "rgba(41,37,36,0.72)" },
    { id: "alerta", label: "9. Etiqueta roja", fontFamily: "Verdana, Geneva, sans-serif", fontWeight: "700", fontStyle: "normal", color: "#ffffff", stroke: "#7f1d1d", bg: "rgba(185,28,28,0.82)" },
    { id: "esmeralda", label: "10. Etiqueta verde", fontFamily: "Tahoma, Geneva, sans-serif", fontWeight: "700", fontStyle: "normal", color: "#ecfdf5", stroke: "#064e3b", bg: "rgba(4,120,87,0.82)" }
  ];

  const TEXT_SIZES = [28, 36, 44, 54, 64, 74, 84, 96, 110, 128];

  const TEXT_POSITIONS = [
    { id: "top", label: "Arriba" },
    { id: "center", label: "Centro" },
    { id: "bottom", label: "Abajo" }
  ];

  const bindFileTrigger = (btn, input) => {
    if (!btn || !input) return;
    btn.addEventListener("click", () => {
      input.value = "";
      input.click();
    });
  };

  bindFileTrigger(uploadImagesBtn, imageInput);
  bindFileTrigger(uploadVideoBtn, videoInput);
  bindFileTrigger(uploadVoiceBtn, voiceInput);
  bindFileTrigger(uploadMusicBtn, musicInput);

  const items = [];
  let isPlaying = false;
  let isExporting = false;
  let currentTime = 0;
  let lastTimestamp = 0;
  let animFrameId = null;

  let audioCtx = null;
  let audioDest = null;
  const mediaSourceMap = new WeakMap();

  let voiceAudio = null;
  let voiceGain = null;
  let musicAudio = null;
  let musicGain = null;

  function hasTitleIntro() {
    const title = (videoTitleInput?.value || "").trim();
    return Boolean(title && titleIntroCheckbox?.checked);
  }

  function getIntroDuration() {
    return hasTitleIntro() ? INTRO_DURATION : 0;
  }

  function sanitizeFilename(raw) {
    const cleaned = (raw || "")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 60);
    return cleaned || "video-1080p";
  }

  function ensureAudioGraph() {
    if (audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioCtx = new AudioContextClass();
    audioDest = audioCtx.createMediaStreamDestination();
  }

  function connectElementToMixer(el, initialVolume = 1, monitorToSpeakers = true) {
    ensureAudioGraph();
    if (!audioCtx || !audioDest || !el) return null;

    let entry = mediaSourceMap.get(el);
    if (!entry) {
      const source = audioCtx.createMediaElementSource(el);
      const gain = audioCtx.createGain();
      source.connect(gain);
      gain.connect(audioDest);
      entry = { source, gain, connectedMonitor: false };
      mediaSourceMap.set(el, entry);
    }

    entry.gain.gain.value = initialVolume;

    if (monitorToSpeakers && !entry.connectedMonitor) {
      entry.gain.connect(audioCtx.destination);
      entry.connectedMonitor = true;
    }

    return entry.gain;
  }

  function fillVolumeSelect(selectEl, defaultVal = 40) {
    if (!selectEl) return;
    selectEl.innerHTML = "";
    for (let v = 0; v <= 100; v += 10) {
      const opt = document.createElement("option");
      opt.value = String(v);
      opt.textContent = `${v}%`;
      if (v === defaultVal) opt.selected = true;
      selectEl.appendChild(opt);
    }
  }
  fillVolumeSelect(musicVolume, 40);

  function getMediaDuration() {
    return items.reduce((sum, item) => {
      if (item.type === "image") return sum + item.duration;
      return sum + Math.max(0.1, item.trimEnd - item.trimStart);
    }, 0);
  }

  function getTotalDuration() {
    return getIntroDuration() + getMediaDuration();
  }

  function updateTimeDisplay() {
    if (!timeDisplay) return;
    timeDisplay.textContent = `${currentTime.toFixed(1)} s / ${getTotalDuration().toFixed(1)} s`;
  }

  function drawTitleIntro() {
    if (!ctx || !canvas) return;
    const title = (videoTitleInput?.value || "").trim();
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, "#0f172a");
    grad.addColorStop(1, "#1e293b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 88px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const maxWidth = canvas.width - 220;
    const words = title.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = words[0] || "";
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    if (current) lines.push(current);

    const lineHeight = 112;
    const totalH = lines.length * lineHeight;
    lines.forEach((line, i) => {
      const y = canvas.height / 2 - totalH / 2 + lineHeight * (i + 0.5);
      ctx.fillText(line, canvas.width / 2, y);
    });
    ctx.restore();
  }

  function drawOverlayText(item) {
    if (!ctx || !canvas || !item) return;
    const text = (item.overlayText || "").trim();
    if (!text) return;

    const style = TEXT_STYLES.find((s) => s.id === item.textStyle) || TEXT_STYLES[1];
    const size = TEXT_SIZES.includes(item.textSize) ? item.textSize : 54;
    const position = item.textPosition || "bottom";

    ctx.save();
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const maxWidth = canvas.width - 160;
    const lines = [];
    for (const paragraph of text.split("\n")) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) {
        lines.push("");
        continue;
      }
      let currentLine = words[0];
      for (let i = 1; i < words.length; i++) {
        const testLine = `${currentLine} ${words[i]}`;
        if (ctx.measureText(testLine).width <= maxWidth) {
          currentLine = testLine;
        } else {
          lines.push(currentLine);
          currentLine = words[i];
        }
      }
      lines.push(currentLine);
    }

    const lineHeight = size * 1.25;
    const blockHeight = lines.length * lineHeight;

    let centerY;
    if (position === "top") {
      centerY = Math.max(140, blockHeight / 2 + 80);
    } else if (position === "center") {
      centerY = canvas.height / 2;
    } else {
      centerY = canvas.height - Math.max(140, blockHeight / 2 + 80);
    }

    if (style.bg) {
      let maxLineWidth = 0;
      for (const line of lines) {
        maxLineWidth = Math.max(maxLineWidth, ctx.measureText(line).width);
      }
      const padX = 36;
      const padY = 20;
      ctx.fillStyle = style.bg;
      ctx.fillRect(
        canvas.width / 2 - maxLineWidth / 2 - padX,
        centerY - blockHeight / 2 - padY,
        maxLineWidth + padX * 2,
        blockHeight + padY * 2
      );
    }

    lines.forEach((line, idx) => {
      const y = centerY - blockHeight / 2 + lineHeight * (idx + 0.5);
      if (style.stroke) {
        ctx.lineWidth = Math.max(4, size / 12);
        ctx.strokeStyle = style.stroke;
        ctx.strokeText(line, canvas.width / 2, y);
      }
      ctx.fillStyle = style.color;
      ctx.fillText(line, canvas.width / 2, y);
    });

    ctx.restore();
  }

  function drawContain(source, w, h, item = null) {
    if (!ctx || !canvas) return;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (source && w && h) {
      const scale = Math.min(canvas.width / w, canvas.height / h);
      const dw = w * scale;
      const dh = h * scale;
      ctx.drawImage(source, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    }
    if (item) drawOverlayText(item);
  }

  function drawEmptyCanvas() {
    if (!ctx || !canvas) return;
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#64748b";
    ctx.font = "600 42px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Agrega imágenes o videos para comenzar", canvas.width / 2, canvas.height / 2);
  }

  drawEmptyCanvas();

  function renderTimeline() {
    if (!timelineEl) return;
    timelineEl.innerHTML = "";
    if (!items.length && !hasTitleIntro()) {
      timelineEl.innerHTML = `<span class="timeline-empty">Tu línea de tiempo aparecerá aquí cuando agregues imágenes o videos.</span>`;
      return;
    }

    const total = getTotalDuration();
    const tracks = document.createElement("div");
    tracks.className = "timeline-tracks";

    const mediaRow = document.createElement("div");
    mediaRow.className = "timeline-row";

    if (hasTitleIntro()) {
      const introClip = document.createElement("div");
      introClip.className = "timeline-clip";
      introClip.style.minWidth = "110px";
      introClip.textContent = `Portada (${INTRO_DURATION.toFixed(1)}s)`;
      mediaRow.appendChild(introClip);
    }

    items.forEach((item, i) => {
      const dur = item.type === "image" ? item.duration : Math.max(0.1, item.trimEnd - item.trimStart);
      const clip = document.createElement("div");
      clip.className = `timeline-clip ${item.type}`;
      clip.style.minWidth = `${Math.max(75, dur * 24)}px`;
      const textBadge = item.overlayText ? " · T" : "";
      clip.textContent = `${item.type === "image" ? "Img" : "Vid"} ${i + 1} (${dur.toFixed(1)}s)${textBadge}`;
      mediaRow.appendChild(clip);
    });
    tracks.appendChild(mediaRow);

    if (voiceAudio) {
      const vStart = Number(voiceStart?.value) || 0;
      const vEnd = voiceEnd?.value ? Number(voiceEnd.value) : total;
      const vDur = Math.max(0.5, vEnd - vStart);
      const voiceRow = document.createElement("div");
      voiceRow.className = "timeline-row";
      const clip = document.createElement("div");
      clip.className = "timeline-clip voice";
      clip.textContent = `Voz en off (${vStart.toFixed(1)}s – ${vEnd.toFixed(1)}s, ${vDur.toFixed(1)}s)`;
      voiceRow.appendChild(clip);
      tracks.appendChild(voiceRow);
    }

    if (musicAudio) {
      const mStart = Number(musicStart?.value) || 0;
      const mEnd = musicEnd?.value ? Number(musicEnd.value) : total;
      const mDur = Math.max(0.5, mEnd - mStart);
      const musicRow = document.createElement("div");
      musicRow.className = "timeline-row";
      const clip = document.createElement("div");
      clip.className = "timeline-clip music";
      clip.textContent = `Música (${musicVolume?.value || 40}%, ${mStart.toFixed(1)}s – ${mEnd.toFixed(1)}s, ${mDur.toFixed(1)}s)`;
      musicRow.appendChild(clip);
      tracks.appendChild(musicRow);
    }

    timelineEl.appendChild(tracks);
  }

  function createTextControls(item, index) {
    const wrapper = document.createElement("div");
    wrapper.className = "controls";
    wrapper.style.width = "100%";
    wrapper.style.marginTop = "0.25rem";

    const textField = document.createElement("div");
    textField.className = "field";
    const textId = `clip-text-${index}`;
    const textLabel = document.createElement("label");
    textLabel.setAttribute("for", textId);
    textLabel.textContent = "Texto en el clip";
    const textInput = document.createElement("input");
    textInput.id = textId;
    textInput.type = "text";
    textInput.placeholder = "Escribe un texto (opcional)";
    textInput.value = item.overlayText || "";
    textInput.addEventListener("input", () => {
      item.overlayText = textInput.value;
      renderTimeline();
      if (!isPlaying) renderFrameAt(currentTime);
    });
    textField.append(textLabel, textInput);

    const styleField = document.createElement("div");
    styleField.className = "field";
    const styleId = `clip-style-${index}`;
    const styleLabel = document.createElement("label");
    styleLabel.setAttribute("for", styleId);
    styleLabel.textContent = "Estilo de texto";
    const styleSelect = document.createElement("select");
    styleSelect.id = styleId;
    TEXT_STYLES.forEach((st) => {
      const opt = document.createElement("option");
      opt.value = st.id;
      opt.textContent = st.label;
      if (st.id === item.textStyle) opt.selected = true;
      styleSelect.appendChild(opt);
    });
    styleSelect.addEventListener("change", () => {
      item.textStyle = styleSelect.value;
      if (!isPlaying) renderFrameAt(currentTime);
    });
    styleField.append(styleLabel, styleSelect);

    const sizeField = document.createElement("div");
    sizeField.className = "field";
    const sizeId = `clip-size-${index}`;
    const sizeLabel = document.createElement("label");
    sizeLabel.setAttribute("for", sizeId);
    sizeLabel.textContent = "Tamaño de texto";
    const sizeSelect = document.createElement("select");
    sizeSelect.id = sizeId;
    TEXT_SIZES.forEach((px, idx) => {
      const opt = document.createElement("option");
      opt.value = String(px);
      opt.textContent = `${idx + 1}. ${px} px`;
      if (px === item.textSize) opt.selected = true;
      sizeSelect.appendChild(opt);
    });
    sizeSelect.addEventListener("change", () => {
      item.textSize = Number(sizeSelect.value);
      if (!isPlaying) renderFrameAt(currentTime);
    });
    sizeField.append(sizeLabel, sizeSelect);

    const posField = document.createElement("div");
    posField.className = "field";
    const posId = `clip-pos-${index}`;
    const posLabel = document.createElement("label");
    posLabel.setAttribute("for", posId);
    posLabel.textContent = "Posición del texto";
    const posSelect = document.createElement("select");
    posSelect.id = posId;
    TEXT_POSITIONS.forEach((pos) => {
      const opt = document.createElement("option");
      opt.value = pos.id;
      opt.textContent = pos.label;
      if (pos.id === item.textPosition) opt.selected = true;
      posSelect.appendChild(opt);
    });
    posSelect.addEventListener("change", () => {
      item.textPosition = posSelect.value;
      if (!isPlaying) renderFrameAt(currentTime);
    });
    posField.append(posLabel, posSelect);

    wrapper.append(textField, styleField, sizeField, posField);
    return wrapper;
  }

  function renderMediaList() {
    if (!mediaListEl) return;
    mediaListEl.innerHTML = "";
    if (!items.length) {
      mediaListEl.innerHTML = `<p style="color: var(--muted); font-size: 0.92rem; margin: 0;">Aún no has subido imágenes ni videos.</p>`;
      renderTimeline();
      drawEmptyCanvas();
      updateTimeDisplay();
      return;
    }

    items.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "media-item";
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", `${item.type === "image" ? "Imagen" : "Video"} ${index + 1}: ${item.name}`);

      const thumb = document.createElement(item.type === "image" ? "img" : "video");
      thumb.className = "thumb";
      thumb.src = item.url;
      if (item.type === "image") {
        thumb.alt = `Miniatura de ${item.name}`;
      } else {
        thumb.muted = true;
        thumb.setAttribute("aria-hidden", "true");
      }
      card.appendChild(thumb);

      const controls = document.createElement("div");
      controls.className = "controls";

      const title = document.createElement("div");
      title.style.width = "100%";
      title.style.fontSize = "0.9rem";
      title.style.fontWeight = "600";
      title.textContent = `${item.type === "image" ? "Imagen" : "Video"} ${index + 1}: ${item.name}`;
      controls.appendChild(title);

      if (item.type === "image") {
        const field = document.createElement("div");
        field.className = "field";
        const selectId = `img-duration-${index}`;
        const label = document.createElement("label");
        label.setAttribute("for", selectId);
        label.textContent = "Duración (segundos)";

        const select = document.createElement("select");
        select.id = selectId;
        for (let d = 0.5; d <= 10.01; d += 0.5) {
          const val = Number(d.toFixed(1));
          const opt = document.createElement("option");
          opt.value = String(val);
          opt.textContent = `${val} s`;
          if (val === item.duration) opt.selected = true;
          select.appendChild(opt);
        }
        select.addEventListener("change", () => {
          item.duration = Number(select.value);
          renderTimeline();
          updateTimeDisplay();
        });
        field.append(label, select);
        controls.appendChild(field);
      } else {
        const startField = document.createElement("div");
        startField.className = "field";
        const startId = `vid-start-${index}`;
        const startLabel = document.createElement("label");
        startLabel.setAttribute("for", startId);
        startLabel.textContent = "Inicio del recorte (s)";
        const startInput = document.createElement("input");
        startInput.id = startId;
        startInput.type = "number";
        startInput.min = "0";
        startInput.max = String(item.rawDuration.toFixed(1));
        startInput.step = "0.5";
        startInput.value = String(item.trimStart);
        startInput.addEventListener("change", () => {
          item.trimStart = Math.max(0, Math.min(Number(startInput.value), item.trimEnd - 0.1));
          startInput.value = String(item.trimStart);
          renderTimeline();
          updateTimeDisplay();
        });
        startField.append(startLabel, startInput);

        const endField = document.createElement("div");
        endField.className = "field";
        const endId = `vid-end-${index}`;
        const endLabel = document.createElement("label");
        endLabel.setAttribute("for", endId);
        endLabel.textContent = "Final del recorte (s)";
        const endInput = document.createElement("input");
        endInput.id = endId;
        endInput.type = "number";
        endInput.min = "0.1";
        endInput.max = String(item.rawDuration.toFixed(1));
        endInput.step = "0.5";
        endInput.value = String(item.trimEnd.toFixed(1));
        endInput.addEventListener("change", () => {
          item.trimEnd = Math.min(item.rawDuration, Math.max(Number(endInput.value), item.trimStart + 0.1));
          endInput.value = String(item.trimEnd.toFixed(1));
          renderTimeline();
          updateTimeDisplay();
        });
        endField.append(endLabel, endInput);

        const volField = document.createElement("div");
        volField.className = "field";
        const volId = `vid-vol-${index}`;
        const volLabel = document.createElement("label");
        volLabel.setAttribute("for", volId);
        volLabel.textContent = "Volumen del video";
        const volSelect = document.createElement("select");
        volSelect.id = volId;
        fillVolumeSelect(volSelect, Math.round(item.volume * 100));
        volSelect.addEventListener("change", () => {
          item.volume = Number(volSelect.value) / 100;
          item.el.volume = item.volume;
          if (item.gainNode) item.gainNode.gain.value = item.volume;
        });
        volField.append(volLabel, volSelect);

        controls.append(startField, endField, volField);
      }

      controls.appendChild(createTextControls(item, index));

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "danger";
      removeBtn.textContent = "Eliminar";
      removeBtn.setAttribute("aria-label", `Eliminar ${item.type === "image" ? "imagen" : "video"} ${index + 1}`);
      removeBtn.addEventListener("click", () => {
        URL.revokeObjectURL(item.url);
        items.splice(index, 1);
        stopPlayback();
        renderMediaList();
      });

      card.appendChild(controls);
      card.appendChild(removeBtn);
      mediaListEl.appendChild(card);
    });

    renderTimeline();
    updateTimeDisplay();
    renderFrameAt(currentTime);
  }

  imageInput?.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        items.push({
          type: "image",
          name: file.name,
          url,
          el: img,
          duration: 2.0,
          overlayText: "",
          textStyle: "moderno",
          textSize: 54,
          textPosition: "bottom"
        });
        renderMediaList();
      };
      img.src = url;
    });
  });

  videoInput?.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.src = url;
      video.playsInline = true;
      video.preload = "auto";
      video.onloadedmetadata = () => {
        items.push({
          type: "video",
          name: file.name,
          url,
          el: video,
          rawDuration: video.duration || 5,
          trimStart: 0,
          trimEnd: video.duration || 5,
          volume: 1.0,
          gainNode: null,
          overlayText: "",
          textStyle: "moderno",
          textSize: 54,
          textPosition: "bottom"
        });
        renderMediaList();
      };
    });
  });

  voiceInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (voiceAudio) {
      voiceAudio.pause();
      URL.revokeObjectURL(voiceAudio.src);
    }
    const url = URL.createObjectURL(file);
    voiceAudio = new Audio(url);
    voiceGain = null;
    if (voiceName) voiceName.textContent = file.name;
    voiceCard?.classList.remove("hidden");
    renderTimeline();
  });

  removeVoiceBtn?.addEventListener("click", () => {
    if (voiceAudio) {
      voiceAudio.pause();
      URL.revokeObjectURL(voiceAudio.src);
      voiceAudio = null;
      voiceGain = null;
    }
    voiceCard?.classList.add("hidden");
    renderTimeline();
  });

  musicInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (musicAudio) {
      musicAudio.pause();
      URL.revokeObjectURL(musicAudio.src);
    }
    const url = URL.createObjectURL(file);
    musicAudio = new Audio(url);
    musicGain = null;
    if (musicName) musicName.textContent = file.name;
    musicCard?.classList.remove("hidden");
    renderTimeline();
  });

  removeMusicBtn?.addEventListener("click", () => {
    if (musicAudio) {
      musicAudio.pause();
      URL.revokeObjectURL(musicAudio.src);
      musicAudio = null;
      musicGain = null;
    }
    musicCard?.classList.add("hidden");
    renderTimeline();
  });

  [voiceStart, voicePauseAt, voiceResumeAt, voiceEnd, musicVolume, musicStart, musicEnd].forEach((el) => {
    el?.addEventListener("change", renderTimeline);
  });

  videoTitleInput?.addEventListener("input", () => {
    renderTimeline();
    updateTimeDisplay();
    if (!isPlaying && currentTime < getIntroDuration()) {
      drawTitleIntro();
    }
  });

  titleIntroCheckbox?.addEventListener("change", () => {
    renderTimeline();
    updateTimeDisplay();
    if (!isPlaying) renderFrameAt(currentTime);
  });

  function getClipAt(t) {
    const intro = getIntroDuration();
    if (t < intro) return { isIntro: true };

    let acc = intro;
    for (const item of items) {
      const dur = item.type === "image" ? item.duration : Math.max(0.1, item.trimEnd - item.trimStart);
      if (t >= acc && t < acc + dur) return { item, localTime: t - acc, dur };
      acc += dur;
    }
    return null;
  }

  function syncAudios(t, playing) {
    if (voiceAudio) {
      const start = Number(voiceStart?.value) || 0;
      const end = voiceEnd?.value ? Number(voiceEnd.value) : getTotalDuration();
      const pauseAt = voicePauseAt?.value ? Number(voicePauseAt.value) : null;
      const resumeAt = voiceResumeAt?.value ? Number(voiceResumeAt.value) : null;
      const inGap = pauseAt !== null && resumeAt !== null && resumeAt > pauseAt && t >= pauseAt && t < resumeAt;
      const shouldPlay = playing && t >= start && t <= end && !inGap;
      if (shouldPlay) {
        if (voiceAudio.paused) voiceAudio.play().catch(() => {});
      } else if (!voiceAudio.paused) {
        voiceAudio.pause();
      }
    }

    if (musicAudio) {
      const mStart = Number(musicStart?.value) || 0;
      const mEnd = musicEnd?.value ? Number(musicEnd.value) : getTotalDuration();
      const vol = (Number(musicVolume?.value) || 0) / 100;
      musicAudio.volume = vol;
      if (musicGain) musicGain.gain.value = vol;
      if (playing && t >= mStart && t <= mEnd) {
        if (musicAudio.paused) musicAudio.play().catch(() => {});
      } else if (!musicAudio.paused) {
        musicAudio.pause();
      }
    }
  }

  function renderFrameAt(t) {
    const found = getClipAt(t);
    if (!found) {
      if (items.length) {
        const last = items[items.length - 1];
        drawContain(last.el, last.el.naturalWidth || last.el.videoWidth, last.el.naturalHeight || last.el.videoHeight, last);
      } else if (hasTitleIntro()) {
        drawTitleIntro();
      }
      return;
    }

    if (found.isIntro) {
      drawTitleIntro();
      items.forEach((other) => {
        if (other.type === "video" && !other.el.paused) other.el.pause();
      });
      return;
    }

    const { item, localTime } = found;
    if (item.type === "image") {
      drawContain(item.el, item.el.naturalWidth, item.el.naturalHeight, item);
    } else {
      const targetTime = item.trimStart + localTime;
      item.el.volume = item.volume;
      if (item.gainNode) item.gainNode.gain.value = item.volume;
      if (Math.abs(item.el.currentTime - targetTime) > 0.25) item.el.currentTime = targetTime;
      if (isPlaying && item.el.paused) item.el.play().catch(() => {});
      drawContain(item.el, item.el.videoWidth, item.el.videoHeight, item);
    }
    items.forEach((other) => {
      if (other.type === "video" && other !== item && !other.el.paused) other.el.pause();
    });
  }

  function stopPlayback() {
    isPlaying = false;
    if (playPauseBtn) playPauseBtn.textContent = "Reproducir video";
    if (animFrameId) cancelAnimationFrame(animFrameId);
    items.forEach((item) => { if (item.type === "video") item.el.pause(); });
    voiceAudio?.pause();
    musicAudio?.pause();
  }

  function tick(timestamp) {
    if (!isPlaying) return;
    const total = getTotalDuration();
    const dt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    currentTime += dt;

    if (currentTime >= total) {
      currentTime = 0;
      if (!isExporting) {
        stopPlayback();
        updateTimeDisplay();
        renderFrameAt(0);
        return;
      }
    }

    renderFrameAt(currentTime);
    syncAudios(currentTime, true);
    updateTimeDisplay();
    if (isExporting && exportProgress) exportProgress.value = Math.min(100, (currentTime / total) * 100);
    animFrameId = requestAnimationFrame(tick);
  }

  playPauseBtn?.addEventListener("click", async () => {
    if (!items.length && !hasTitleIntro()) return alert("Agrega al menos una imagen o video en el Paso #1.");
    if (isPlaying) {
      stopPlayback();
    } else {
      ensureAudioGraph();
      if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume().catch(() => {});
      if (voiceAudio) voiceGain = connectElementToMixer(voiceAudio, 1, true);
      if (musicAudio) musicGain = connectElementToMixer(musicAudio, (Number(musicVolume?.value) || 0) / 100, true);
      items.forEach((it) => {
        if (it.type === "video") it.gainNode = connectElementToMixer(it.el, it.volume, true);
      });

      isPlaying = true;
      playPauseBtn.textContent = "Pausar video";
      lastTimestamp = performance.now();
      if (voiceAudio && currentTime === 0) voiceAudio.currentTime = 0;
      if (musicAudio && currentTime === 0) musicAudio.currentTime = 0;
      animFrameId = requestAnimationFrame(tick);
    }
  });

  exportBtn?.addEventListener("click", async () => {
    const total = getTotalDuration();
    if ((!items.length && !hasTitleIntro()) || total <= 0) {
      return alert("Agrega al menos una imagen o video antes de exportar.");
    }
    if (!canvas || !canvas.captureStream) return alert("Tu navegador no soporta exportación desde canvas.");

    const titleBase = sanitizeFilename(videoTitleInput?.value);

    stopPlayback();
    currentTime = 0;
    isExporting = true;
    exportBtn.disabled = true;
    if (exportProgress) {
      exportProgress.style.display = "block";
      exportProgress.value = 0;
    }
    if (exportStatus) exportStatus.textContent = `Renderizando "${titleBase}" en 1080p... Por favor espera sin cerrar esta pestaña.`;

    ensureAudioGraph();
    if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume().catch(() => {});

    if (voiceAudio) {
      voiceAudio.currentTime = 0;
      voiceGain = connectElementToMixer(voiceAudio, 1, true);
    }
    if (musicAudio) {
      musicAudio.currentTime = 0;
      musicGain = connectElementToMixer(musicAudio, (Number(musicVolume?.value) || 0) / 100, true);
    }
    items.forEach((it) => {
      if (it.type === "video") {
        it.el.muted = false;
        it.gainNode = connectElementToMixer(it.el, it.volume, true);
      }
    });

    const videoStream = canvas.captureStream(30);
    const combinedTracks = [...videoStream.getVideoTracks()];
    if (audioDest && audioDest.stream) {
      combinedTracks.push(...audioDest.stream.getAudioTracks());
    }
    const combinedStream = new MediaStream(combinedTracks);

    const candidates = [
      "video/mp4;codecs=avc1,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
    const ext = mimeType.startsWith("video/mp4") ? "mp4" : "webm";

    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 6_000_000
    });
    const chunks = [];

    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${titleBase}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      isExporting = false;
      exportBtn.disabled = false;
      if (exportProgress) exportProgress.value = 100;
      if (exportStatus) exportStatus.textContent = `¡Listo! Tu video se ha descargado como ${titleBase}.${ext}.`;
    };

    recorder.start();
    isPlaying = true;
    lastTimestamp = performance.now();
    animFrameId = requestAnimationFrame(tick);

    setTimeout(() => {
      stopPlayback();
      recorder.stop();
    }, total * 1000 + 250);
  });
})();
