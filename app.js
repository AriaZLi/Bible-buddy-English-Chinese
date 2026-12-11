import { createStore } from "./store.js?v=10";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const state = {
  books: [],
  cache: new Map(), // book id -> chapters
  book: 17, ch: 2, // Esther 2
  view: null,      // {b,c1,v1,c2,v2} when showing a range only
  sel: null,       // {b,c1,v1,c2,v2}
  anchor: null,    // first tapped verse {c,v}
  lang: localStorage.getItem("bb.lang") || "both",
  notes: [],
};

/* ---------------- data ---------------- */
async function loadBook(id) {
  if (!state.cache.has(id)) {
    const r = await fetch(`data/b/${String(id).padStart(2, "0")}.json`);
    state.cache.set(id, await r.json());
  }
  return state.cache.get(id);
}
const bookById = (id) => state.books[id - 1];

/* ---------------- references ---------------- */
const aliases = new Map();
function buildAliases() {
  const norm = (s) => s.toLowerCase().replace(/[\s.]/g, "");
  for (const b of state.books) {
    for (const a of [b.en, b.zh, b.zhs, b.ab]) aliases.set(norm(a), b.id);
  }
  const extra = { psalm: 19, ps: 19, psa: 19, song: 22, songofsongs: 22, canticles: 22, sos: 22, jn: 43, jhn: 43, mt: 40, mk: 41, lk: 42, rev: 66, revelations: 66, phil: 50, phm: 57, jas: 59, jude: 65 };
  for (const [k, v] of Object.entries(extra)) aliases.set(k, v);
  return norm;
}
let normName;
function findBook(name) {
  const n = normName(name);
  if (!n) return null;
  if (aliases.has(n)) return aliases.get(n);
  // unique prefix of English name (e.g. "esth", "gen", "1cor")
  const hits = state.books.filter((b) => normName(b.en).startsWith(n));
  if (hits.length >= 1 && n.length >= 2) return hits[0].id;
  const zhHits = state.books.filter((b) => b.zh.startsWith(name.trim()));
  return zhHits.length ? zhHits[0].id : null;
}

function parseRef(text) {
  const t = text.trim().replace(/[：]/g, ":").replace(/\s+/g, " ");
  const m = t.match(/^(.+?)\s*(\d+)(?:\s*:\s*(\d+))?(?:\s*(?:-|–|—|~|to|至|到)\s*(\d+)(?:\s*:\s*(\d+))?)?\s*$/i);
  if (!m) return null;
  const b = findBook(m[1]);
  if (!b) return null;
  const book = bookById(b);
  let c1 = +m[2], v1 = m[3] ? +m[3] : null, c2, v2;
  if (m[4] && m[5]) { c2 = +m[4]; v2 = +m[5]; }
  else if (m[4] && v1) { c2 = c1; v2 = +m[4]; }
  else if (m[4]) { c2 = +m[4]; v2 = null; }
  else { c2 = c1; v2 = v1; }
  c1 = clamp(c1, 1, book.ch.length); c2 = clamp(c2, c1, book.ch.length);
  v1 = v1 ? clamp(v1, 1, book.ch[c1 - 1]) : null;
  v2 = v2 ? clamp(v2, 1, book.ch[c2 - 1]) : null;
  return { b, c1, v1, c2, v2 };
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function refText(r, lang = "en") {
  const bk = bookById(r.b);
  const name = lang === "zh" ? bk.zh : bk.en;
  if (!r.v1) return r.c2 && r.c2 !== r.c1 ? `${name} ${r.c1}-${r.c2}` : `${name} ${r.c1}`;
  if (r.c1 === r.c2) return r.v1 === r.v2 ? `${name} ${r.c1}:${r.v1}` : `${name} ${r.c1}:${r.v1}-${r.v2}`;
  return `${name} ${r.c1}:${r.v1}-${r.c2}:${r.v2}`;
}
const cmp = (c1, v1, c2, v2) => (c1 - c2) || (v1 - v2);
function inRange(r, b, c, v) {
  if (!r || r.b !== b) return false;
  const v1 = r.v1 || 1, v2 = r.v2 || 999;
  return cmp(c, v, r.c1, v1) >= 0 && cmp(c, v, r.c2, v2) <= 0;
}
function overlapsChapter(r, b, c) { return r && r.b === b && c >= r.c1 && c <= r.c2; }

/* ---------------- background ---------------- */
let bgToken = 0;
function setBackground(b, c) {
  const token = ++bgToken;
  const img = $("bgImg");
  const pad = (n, w) => String(n).padStart(w, "0");
  const tries = [`img/ch/${pad(b, 2)}-${pad(c, 3)}.webp`, `img/book/${pad(b, 2)}.webp`];
  const hue = (b * 37) % 360;
  const fallback = `radial-gradient(ellipse at 30% 20%, hsl(${hue} 45% 45%), transparent 60%), radial-gradient(ellipse at 80% 90%, hsl(${(hue + 50) % 360} 40% 30%), transparent 60%), linear-gradient(160deg, hsl(${hue} 30% 22%), hsl(${(hue + 30) % 360} 35% 12%))`;
  img.classList.remove("on");
  const attempt = (i) => {
    if (token !== bgToken) return;
    if (i >= tries.length) {
      img.style.backgroundImage = fallback;
      setTimeout(() => img.classList.add("on"), 30);
      return;
    }
    const probe = new Image();
    probe.onload = () => {
      if (token !== bgToken) return;
      img.style.backgroundImage = `url("${tries[i]}")`;
      setTimeout(() => img.classList.add("on"), 30);
    };
    probe.onerror = () => attempt(i + 1);
    probe.src = tries[i];
  };
  setTimeout(() => attempt(0), 200);
}

/* ---------------- rendering ---------------- */
function notedVerses(b, c) {
  const set = new Set();
  for (const n of state.notes) {
    const r = n.ref;
    if (!r || !overlapsChapter(r, b, c)) continue;
    const from = r.c1 === c ? (r.v1 || 1) : 1;
    const to = r.c2 === c ? (r.v2 || 999) : 999;
    for (let v = from; v <= Math.min(to, 200); v++) set.add(v);
  }
  return set;
}

function verseHTML(b, c, v, en, zh, noted) {
  const sel = inRange(state.sel, b, c, v) ? " sel" : "";
  const zhHtml = zh ? `<p class="zhv" lang="zh-CN">${esc(zh)}</p>` : `<p class="zhv merged" lang="zh-CN">（和合本此节并入上节）</p>`;
  return `<div class="verse${sel}" data-c="${c}" data-v="${v}" id="v${c}-${v}">
    <div class="vnum">${c}:${v}${noted ? '<span class="dot" title="Has notes"></span>' : ""}</div>
    <div><p class="en" lang="en">${esc(en)}</p>${zhHtml}</div></div>`;
}

async function render({ scrollTo } = {}) {
  stopSpeech();
  const bk = bookById(state.book);
  const chs = await loadBook(state.book);
  const box = $("verses");
  $("reader").className = `card lang-${state.lang}`;
  let html = "";
  if (state.view) {
    const r = state.view;
    $("title").innerHTML = `${esc(refText(r))}<span class="zh">${esc(refText(r, "zh"))}</span>`;
    for (let c = r.c1; c <= r.c2; c++) {
      if (r.c2 > r.c1) html += `<div class="chsep">${esc(bk.en)} ${c} · ${esc(bk.zh)} 第${c}章</div>`;
      const noted = notedVerses(state.book, c);
      chs[c - 1].forEach(([en, zh], i) => {
        const v = i + 1;
        if (inRange({ ...r, v1: r.v1 || 1, v2: r.v2 || 999 }, state.book, c, v)) html += verseHTML(state.book, c, v, en, zh, noted.has(v));
      });
    }
    html += `<p class="hint"><button class="link" id="showFull">Show the whole chapter 显示整章</button></p>`;
  } else {
    $("title").innerHTML = `${esc(bk.en)} ${state.ch}<span class="zh">${esc(bk.zh)} 第${state.ch}章</span>`;
    const noted = notedVerses(state.book, state.ch);
    chs[state.ch - 1].forEach(([en, zh], i) => { html += verseHTML(state.book, state.ch, i + 1, en, zh, noted.has(i + 1)); });
  }
  box.innerHTML = html;
  $("showFull")?.addEventListener("click", () => { state.view = null; render(); });
  syncPickers();
  setBackground(state.book, state.view ? state.view.c1 : state.ch);
  updateSelBar();
  const hash = "#" + encodeURIComponent(state.view ? refText(state.view) : state.sel ? refText(state.sel) : `${bk.en} ${state.ch}`);
  if (location.hash !== hash) history.replaceState(null, "", hash);
  localStorage.setItem("bb.last", decodeURIComponent(hash.slice(1)));
  if (scrollTo) document.getElementById(scrollTo)?.scrollIntoView({ block: "center" });
  else window.scrollTo({ top: 0 });
}

function syncPickers() {
  const bk = bookById(state.book);
  $("bookSel").value = state.book;
  const cs = $("chSel");
  if (cs.dataset.book != state.book) {
    cs.innerHTML = bk.ch.map((_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
    cs.dataset.book = state.book;
  }
  cs.value = state.view ? state.view.c1 : state.ch;
  document.querySelectorAll("#langSeg button").forEach((b) => b.classList.toggle("on", b.dataset.lang === state.lang));
}

function go(r) {
  state.book = r.b;
  state.ch = r.c1;
  state.anchor = null;
  if (r.v1) {
    state.view = null;
    state.sel = { b: r.b, c1: r.c1, v1: r.v1, c2: r.c2, v2: r.v2 };
    if (r.c2 !== r.c1) state.view = { ...state.sel };
    render({ scrollTo: `v${r.c1}-${r.v1}` });
  } else {
    state.sel = null;
    state.view = r.c2 > r.c1 ? { b: r.b, c1: r.c1, v1: null, c2: r.c2, v2: null } : null;
    render();
  }
}

function step(d) {
  const bk = bookById(state.book);
  let b = state.book, c = (state.view ? state.view.c1 : state.ch) + d;
  if (c < 1) { if (b === 1) return; b--; c = bookById(b).ch.length; }
  else if (c > bk.ch.length) { if (b === 66) return; b++; c = 1; }
  state.view = null; state.sel = null;
  go({ b, c1: c, c2: c });
}

/* ---------------- selection ---------------- */
function onVerseClick(e) {
  const el = e.target.closest(".verse");
  if (!el) return;
  const c = +el.dataset.c, v = +el.dataset.v, b = state.book;
  const single = state.sel && state.sel.c1 === state.sel.c2 && state.sel.v1 === state.sel.v2;
  if ((state.rangeMode || e.shiftKey) && state.sel && state.sel.b === b) {
    // extend the current selection to the tapped verse
    const a = { c: state.sel.c1, v: state.sel.v1 };
    const [s, t] = cmp(a.c, a.v, c, v) <= 0 ? [a, { c, v }] : [{ c, v }, a];
    state.sel = { b, c1: s.c, v1: s.v, c2: t.c, v2: t.v };
  } else if (single && state.sel.c1 === c && state.sel.v1 === v && !tts.playing) {
    state.sel = null; // tap the selected verse again to unselect
  } else {
    state.sel = { b, c1: c, v1: v, c2: c, v2: v }; // a new tap replaces the old selection
  }
  setRangeMode(false);
  document.querySelectorAll(".verse").forEach((x) => x.classList.toggle("sel", inRange(state.sel, b, +x.dataset.c, +x.dataset.v)));
  updateSelBar();
  if (tts.playing && state.sel) startSpeech(); // read the newly tapped verse instead
}
function setRangeMode(on) {
  state.rangeMode = on;
  $("selRange").classList.toggle("on", on);
  $("selRange").textContent = on ? "Now tap the last verse 点最后一节" : "↔ Range 范围";
}
function updateSelBar() {
  const bar = $("selBar");
  if (!state.sel) { bar.hidden = true; return; }
  bar.hidden = false;
  $("selRef").textContent = refText(state.sel);
  $("selOnly").hidden = !!state.view;
}
async function selectedText() {
  const chs = await loadBook(state.sel.b);
  const out = [refText(state.sel) + " · " + refText(state.sel, "zh")];
  for (let c = state.sel.c1; c <= state.sel.c2; c++) {
    chs[c - 1].forEach(([en, zh], i) => {
      if (!inRange(state.sel, state.sel.b, c, i + 1)) return;
      const lines = [];
      if (state.lang !== "zh") lines.push(en);
      if (state.lang !== "en" && zh) lines.push(zh);
      out.push(`${c}:${i + 1} ${lines.join("\n")}`);
    });
  }
  return out.join("\n");
}

/* ---------------- read aloud (Web Speech API) ---------------- */
const synth = window.speechSynthesis;
const tts = { queue: [], i: 0, playing: false, paused: false, gotBoundary: false };
let voices = [];
const segmenter = "Segmenter" in Intl ? new Intl.Segmenter("zh", { granularity: "word" }) : null;

function voiceScore(v) {
  let s = 0;
  if (/natural|online|neural/i.test(v.name)) s += 3;
  if (/google/i.test(v.name)) s += 2;
  if (v.localService) s += 1;
  return s;
}
function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
  const fill = (sel, test, key) => {
    const list = voices.filter((v) => test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a));
    const saved = localStorage.getItem(key);
    sel.innerHTML = list.map((v) => `<option value="${esc(v.name)}">${esc(v.name.replace(/^Microsoft |^Google /, "").slice(0, 34))}</option>`).join("") || `<option value="">(no voice)</option>`;
    if (saved && list.some((v) => v.name === saved)) sel.value = saved;
  };
  fill($("voiceEn"), (l) => /^en/i.test(l), "bb.vEn");
  fill($("voiceZh"), (l) => /^(zh|cmn)/i.test(l) && !/HK|yue/i.test(l), "bb.vZh");
}

async function buildQueue() {
  const r = state.sel || state.view || { b: state.book, c1: state.ch, v1: null, c2: state.ch, v2: null };
  const items = [];
  document.querySelectorAll(".verse").forEach((el) => {
    const c = +el.dataset.c, v = +el.dataset.v;
    if (!inRange({ ...r, v1: r.v1 || 1, v2: r.v2 || 999 }, r.b, c, v)) return;
    if (state.lang !== "zh") items.push({ el, p: el.querySelector(".en"), lang: "en", c, v });
    const zp = el.querySelector(".zhv:not(.merged)");
    if (state.lang !== "en" && zp) items.push({ el, p: zp, lang: "zh", c, v });
  });
  return items;
}

function clearMarks() {
  document.querySelectorAll(".verse.speaking").forEach((e) => e.classList.remove("speaking"));
  document.querySelectorAll("p[data-raw]").forEach((p) => { p.textContent = p.dataset.raw; delete p.dataset.raw; });
}
function markWord(p, start, len) {
  const raw = p.dataset.raw ?? p.textContent;
  p.dataset.raw = raw;
  if (!len) {
    if (p.lang === "zh-CN" && segmenter) {
      for (const s of segmenter.segment(raw)) {
        if (start >= s.index && start < s.index + s.segment.length) { start = s.index; len = s.segment.length; break; }
      }
    } else {
      const m = raw.slice(start).match(/^[\w'’-]+/);
      len = m ? m[0].length : 1;
    }
  }
  len = Math.max(1, len || 1);
  p.innerHTML = esc(raw.slice(0, start)) + `<mark class="w">${esc(raw.slice(start, start + len))}</mark>` + esc(raw.slice(start + len));
}

/* recorded English audio (OpenAI voice) for books listed in data/audio.json */
let audioBooks = [];
const audioRate = () => Math.min(1.5, Math.max(0.5, +$("rateEn").value + 0.15)); // slider 0.75 -> 0.9x
let audioChapters = {}; // book id -> chapters recorded one by one (e.g. from Suno)
const hasRecording = (it) => it.lang === "en" && (audioBooks.includes(state.book) || (audioChapters[state.book] || []).includes(it.c));

function wordTimeline(text) {
  // estimate when each word is spoken: longer words and punctuation pauses take more time
  const words = [...text.matchAll(/[\w'’-]+[^\w'’-]*/g)];
  let t = 0;
  const marks = words.map((m) => {
    const word = m[0].match(/^[\w'’-]+/)[0];
    const tail = m[0].slice(word.length);
    const start = t;
    t += word.length + 2 + (/[.;:?!]/.test(tail) ? 7 : /[,]/.test(tail) ? 4 : 0);
    return { index: m.index, len: word.length, start };
  });
  return { marks, total: t || 1 };
}

function playRecording(it) {
  const a = tts.audio || (tts.audio = new Audio());
  const tl = wordTimeline(it.p.dataset.raw);
  const pad = (n, w) => String(n).padStart(w, "0");
  clearInterval(tts.timer);
  a.onended = () => { clearInterval(tts.timer); if (tts.current === it) { tts.i++; speakNext(); } };
  a.onerror = () => { clearInterval(tts.timer); if (tts.current === it) { it.noAudio = true; speakNext(); } };
  a.src = `audio/en/${pad(state.book, 2)}/${pad(it.c, 3)}-${pad(it.v, 3)}.mp3`;
  a.preservesPitch = true;
  a.playbackRate = audioRate();
  a.play().catch(() => { if (tts.current === it) { it.noAudio = true; speakNext(); } });
  let last = -1;
  tts.timer = setInterval(() => {
    if (!a.duration || a.paused) return;
    const lead = 0.15, tail = 0.35; // short silences at the start and end of each clip
    const f = Math.min(0.999, Math.max(0, (a.currentTime - lead) / Math.max(0.1, a.duration - lead - tail)));
    const pos = f * tl.total;
    let k = 0;
    while (k + 1 < tl.marks.length && tl.marks[k + 1].start <= pos) k++;
    if (k !== last && tl.marks[k]) { last = k; markWord(it.p, tl.marks[k].index, tl.marks[k].len); }
  }, 60);
}

function speakNext() {
  if (!tts.playing) return;
  clearMarks();
  if (tts.i >= tts.queue.length) { stopSpeech(); toast("Finished reading 朗读完毕"); return; }
  const it = tts.queue[tts.i];
  const text = it.p.textContent;
  it.p.dataset.raw = text;
  it.el.classList.add("speaking");
  it.el.scrollIntoView({ block: "center", behavior: "smooth" });
  tts.current = it;
  if (hasRecording(it) && !it.noAudio) {
    $("ttsWhere").textContent = `${it.c}:${it.v} EN 🎙`;
    playRecording(it);
    return;
  }
  $("ttsWhere").textContent = `${it.c}:${it.v} ${it.lang === "en" ? "EN" : "中文"}`;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = it.lang === "en" ? "en-US" : "zh-CN";
  const vName = (it.lang === "en" ? $("voiceEn") : $("voiceZh")).value;
  const voice = voices.find((v) => v.name === vName);
  if (voice) u.voice = voice;
  u.rate = +(it.lang === "en" ? $("rateEn") : $("rateZh")).value;
  let fallbackTimer = null;
  let gotBoundary = false;
  // Some voices (often Chinese) send no word boundaries: step through words on a timer instead.
  if (it.lang === "zh" && segmenter) {
    const segs = [...segmenter.segment(text)].filter((s) => s.isWordLike);
    const per = 260 / u.rate;
    let k = 0;
    const tick = () => {
      if (gotBoundary || k >= segs.length || !tts.playing) return;
      if (!tts.paused) { markWord(it.p, segs[k].index, segs[k].segment.length); k++; }
      fallbackTimer = setTimeout(tick, per * Math.max(1, segs[k - 1]?.segment.length || 1));
    };
    fallbackTimer = setTimeout(() => { if (!gotBoundary) tick(); }, 700);
  }
  u.onboundary = (e) => {
    if (e.name && e.name !== "word") return;
    gotBoundary = true;
    markWord(it.p, e.charIndex, e.charLength);
  };
  u.onend = () => { clearTimeout(fallbackTimer); if (tts.utter === u) { tts.i++; speakNext(); } };
  u.onerror = (e) => { clearTimeout(fallbackTimer); if (e.error !== "interrupted" && e.error !== "canceled" && tts.utter === u) { tts.i++; speakNext(); } };
  tts.utter = u;
  synth.speak(u);
}

async function startSpeech() {
  if (!synth && !audioBooks.includes(state.book) && !audioChapters[state.book]) { toast("Read-aloud isn't supported in this browser"); return; }
  stopSpeech();
  tts.queue = await buildQueue();
  if (!tts.queue.length) return;
  tts.i = 0; tts.playing = true; tts.paused = false;
  $("ttsBar").hidden = false;
  $("selBar").hidden = true;
  $("readBtn").classList.add("on");
  $("ttsPlay").textContent = "⏸";
  speakNext();
}
function stopSpeech() {
  tts.playing = false; tts.paused = false; tts.utter = null; tts.current = null;
  clearInterval(tts.timer);
  if (tts.audio) { tts.audio.pause(); tts.audio.removeAttribute("src"); }
  if (synth) synth.cancel();
  clearMarks();
  $("ttsBar").hidden = true;
  $("readBtn").classList.remove("on");
  updateSelBar();
}
function togglePause() {
  if (!tts.playing) return;
  const rec = tts.audio && tts.current && hasRecording(tts.current) && !tts.current.noAudio;
  if (tts.paused) { rec ? tts.audio.play() : synth.resume(); tts.paused = false; $("ttsPlay").textContent = "⏸"; }
  else { rec ? tts.audio.pause() : synth.pause(); tts.paused = true; $("ttsPlay").textContent = "▶"; }
}

/* ---------------- notes ---------------- */
let store;
const pad2 = (n) => String(n).padStart(2, "0");
function localDT(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function openDrawer(prefillRef) {
  $("drawer").hidden = false;
  if (needsSignIn()) return;
  if (prefillRef) {
    resetForm();
    $("nRef").value = prefillRef;
    const last = JSON.parse(localStorage.getItem("bb.lastMeta") || "{}");
    $("nTeacher").value = last.teacher || "";
    $("nLesson").value = last.lesson || "";
    $("nText").focus();
  }
  renderNotes();
}
function resetForm() {
  $("nId").value = ""; $("nRef").value = state.sel ? refText(state.sel) : `${bookById(state.book).en} ${state.ch}`;
  $("nText").value = ""; $("nAt").value = localDT();
  $("nCancel").hidden = true; $("nSave").textContent = "Save note";
}

async function saveNote(e) {
  e.preventDefault();
  const ref = parseRef($("nRef").value);
  if (!ref) { toast("Couldn't read that passage. Try e.g. Genesis 1:3-5"); return; }
  const existing = state.notes.find((n) => n.id === $("nId").value);
  const note = {
    ...(existing || {}),
    id: $("nId").value || undefined,
    ref, refText: refText(ref), refZh: refText(ref, "zh"),
    teacher: $("nTeacher").value.trim(),
    lesson: $("nLesson").value.trim(),
    at: new Date($("nAt").value).toISOString(),
    text: $("nText").value.trim(),
  };
  localStorage.setItem("bb.lastMeta", JSON.stringify({ teacher: note.teacher, lesson: note.lesson }));
  try {
    await store.save(note);
    toast("Note saved 已保存");
    resetForm();
  } catch (err) { console.error(err); toast("Couldn't save: " + err.message); }
}

function editNote(id) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  $("nId").value = n.id; $("nRef").value = n.refText; $("nTeacher").value = n.teacher || "";
  $("nLesson").value = n.lesson || ""; $("nAt").value = localDT(new Date(n.at)); $("nText").value = n.text;
  $("nCancel").hidden = false; $("nSave").textContent = "Update note";
  $("drawer").scrollTo({ top: 0, behavior: "smooth" });
}

function filters() {
  return {
    words: $("qText").value.trim().toLowerCase().split(/\s+/).filter(Boolean),
    teacher: $("qTeacher").value, lesson: $("qLesson").value,
    from: $("qFrom").value ? new Date($("qFrom").value + "T00:00") : null,
    to: $("qTo").value ? new Date($("qTo").value + "T23:59:59") : null,
    chapter: $("qThisCh").classList.contains("on") ? { b: state.book, c: state.view ? state.view.c1 : state.ch } : null,
  };
}
function highlight(text, words) {
  let h = esc(text);
  for (const w of words) h = h.replace(new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (m) => `<mark>${m}</mark>`);
  return h;
}
function renderNotes() {
  const f = filters();
  const notes = state.notes.slice().sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  const uniq = (k) => [...new Set(notes.map((n) => n[k]).filter(Boolean))].sort();
  for (const [sel, list, label, key] of [["qTeacher", "teacherList", "All teachers", "teacher"], ["qLesson", "lessonList", "All lessons", "lesson"]]) {
    const vals = uniq(key), cur = $(sel).value;
    $(sel).innerHTML = `<option value="">${label}</option>` + vals.map((v) => `<option>${esc(v)}</option>`).join("");
    $(sel).value = vals.includes(cur) ? cur : "";
    $(list).innerHTML = vals.map((v) => `<option value="${esc(v)}">`).join("");
  }
  const shown = notes.filter((n) => {
    const hay = [n.text, n.refText, n.refZh, n.teacher, n.lesson].join(" ").toLowerCase();
    if (f.words.some((w) => !hay.includes(w))) return false;
    if (f.teacher && n.teacher !== $("qTeacher").value) return false;
    if (f.lesson && n.lesson !== $("qLesson").value) return false;
    const at = new Date(n.at);
    if (f.from && at < f.from) return false;
    if (f.to && at > f.to) return false;
    if (f.chapter && !overlapsChapter(n.ref, f.chapter.b, f.chapter.c)) return false;
    return true;
  });
  $("qCount").textContent = `${shown.length} of ${notes.length} notes`;
  $("noteList").innerHTML = shown.map((n) => {
    const d = new Date(n.at);
    const when = d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    const meta = [when, n.teacher && "👤 " + esc(n.teacher), n.lesson && "📖 " + esc(n.lesson)].filter(Boolean).join(" · ");
    return `<li class="note" data-id="${n.id}">
      <div class="head"><button class="ref" data-act="open">${highlight(n.refText, f.words)}</button><span class="meta">${esc(n.refZh || "")}</span></div>
      <div class="meta">${meta}</div>
      <div class="body">${highlight(n.text, f.words)}</div>
      <div class="tools"><button class="link" data-act="edit">Edit</button><button class="link" data-act="del">Delete</button></div></li>`;
  }).join("") || `<li class="muted">No notes yet. Select verses and tap 📝 Note. 选取经文后点“笔记”。</li>`;
}

function onNoteListClick(e) {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = btn.closest(".note").dataset.id;
  const n = state.notes.find((x) => x.id === id);
  if (btn.dataset.act === "open") { go(n.ref); if (matchMedia("(max-width: 720px)").matches) $("drawer").hidden = true; }
  if (btn.dataset.act === "edit") editNote(id);
  if (btn.dataset.act === "del" && confirm(`Delete this note on ${n.refText}?`)) store.remove(id).then(() => toast("Deleted"));
}

function exportNotes() {
  const blob = new Blob([JSON.stringify(state.notes, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `bible-notes-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const needsSignIn = () => store.cloud && !store.user;
function updateAuthUI() {
  const gated = needsSignIn();
  $("signInGate").hidden = !gated;
  $("notesBody").hidden = gated;
  $("selNote").textContent = gated ? "📝 Sign in to note" : "📝 Note";
  const btn = $("authBtn");
  if (!store.cloud) {
    btn.hidden = true;
    $("syncTag").textContent = "Saved on this device";
    return;
  }
  btn.hidden = false;
  const u = store.user;
  btn.textContent = u ? `Sign out` : (matchMedia("(max-width: 720px)").matches ? `Sign in` : `Sign in with Google`);
  btn.title = u ? u.email || "" : "";
  $("syncTag").textContent = u ? `Synced · ${u.displayName || u.email}` : "Sign in to sync across devices";
}

/* ---------------- misc ---------------- */
let toastT;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2200);
}

/* ---------------- offline download ---------------- */
const OFFLINE_CACHE = "bb-offline";
const FB_LIB = ["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"].map((f) => "https://www.gstatic.com/firebasejs/10.12.2/" + f);
let offlineList = null, offlineBusy = false;
const mb = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : Math.max(1, Math.round(b / 1e6)) + " MB");
function offlineState() { try { return JSON.parse(localStorage.getItem("bb.offline") || "null"); } catch { return null; } }
async function loadOfflineList() {
  if (!offlineList) offlineList = await (await fetch("data/offline.json", { cache: "no-cache" })).json();
  return offlineList;
}
function shellUrls() {
  const urls = new Set(["./", "index.html", "sw.js", "data/offline.json"]);
  document.querySelectorAll("script[src], link[rel=stylesheet][href], link[rel=manifest]").forEach((el) => {
    const u = new URL(el.src || el.href, location.href);
    if (u.origin === location.origin) urls.add(u.pathname.replace(/^\//, "") + u.search);
  });
  const v = (document.querySelector('script[type=module]')?.src.match(/\?v=\d+/) || [""])[0];
  urls.add("store.js" + v);
  return [...urls];
}
const voiceBooks = () => { try { return JSON.parse(localStorage.getItem("bb.offlineVoices") || "[]"); } catch { return []; } };
const voiceFilesOf = (l, b) => l.voices.files.filter(([p]) => p.startsWith(`audio/en/${String(b).padStart(2, "0")}/`));
async function renderOffline() {
  const st = offlineState();
  const vb = voiceBooks();
  $("offlinePill").classList.toggle("on", !!st);
  if (offlineBusy) return;
  try {
    const l = await loadOfflineList();
    $("offlineAll").querySelector(".osize").textContent = `About ${mb(l.text.bytes + l.pictures.bytes)} needed.`;
    $("offlineEverything").textContent = `⬇ Save everything, including all recorded voices (about ${mb(l.text.bytes + l.pictures.bytes + l.voices.bytes)}, use Wi-Fi)`;
    const sel = $("offlineBook"), cur = sel.value || String(state.book);
    sel.innerHTML = state.books.map((b) => {
      const size = voiceFilesOf(l, b.id).reduce((a, [, n]) => a + n, 0);
      return `<option value="${b.id}">${vb.includes(b.id) ? "✓ " : ""}${esc(b.en)} ${esc(b.zh)} (${mb(size)})</option>`;
    }).join("");
    sel.value = cur;
  } catch { /* offline: keep what is shown */ }
  const saved = vb.length ? ` Voices saved for: ${vb.map((id) => bookById(id).en).join(", ")}.` : "";
  if (st) {
    $("offlineMsg").textContent = `✓ The whole Bible text and pictures are saved on this device (${new Date(st.at).toLocaleDateString()}), so the app works without internet.${saved} 已可离线使用。`;
  } else {
    $("offlineMsg").textContent = "Saves the whole Bible text and all the pictures on this device, so the app works with no internet. Then add recorded voices one book at a time below. Please use Wi-Fi. 下载后无网络也能使用（建议用 Wi-Fi）。";
  }
  $("offlineRemove").hidden = !st && !vb.length;
}
async function makeOffline(bookId) {
  if (offlineBusy) return;
  if (!("caches" in window)) { toast("This browser can't save the app for offline use"); return; }
  offlineBusy = true;
  $("offlineAll").disabled = $("offlineVoice").disabled = $("offlineEverything").disabled = true;
  $("offlineProg").hidden = false;
  let ok = false;
  try {
    const l = await loadOfflineList();
    const files = bookId === "all" ? [...l.text.files, ...l.pictures.files, ...l.voices.files] : bookId ? voiceFilesOf(l, bookId) : [...l.text.files, ...l.pictures.files];
    const total = files.reduce((a, [, s]) => a + s, 0);
    try { await navigator.storage?.persist?.(); } catch {}
    const est = await navigator.storage?.estimate?.().catch(() => null);
    if (est && est.quota && est.quota - est.usage < total * 1.1) {
      $("offlineMsg").textContent = `Not enough free space on this device (needs about ${mb(total)}).`;
      return;
    }
    const cache = await caches.open(OFFLINE_CACHE);
    for (const u of [...shellUrls(), ...FB_LIB]) { try { await cache.add(new Request(u, { cache: "reload" })); } catch {} }
    const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname.replace(/^\//, "")));
    let done = 0, doneBytes = 0, failed = 0, i = 0;
    const what = bookId === "all" ? "everything" : bookId ? `${bookById(bookId).en} voices` : "Bible text and pictures";
    const show = () => {
      $("offlineBar").style.width = `${(doneBytes / Math.max(1, total)) * 100}%`;
      $("offlineMsg").textContent = `Saving ${what}… ${mb(doneBytes)} of ${mb(total)} (${done} of ${files.length} files). Please keep this page open. 正在下载，请勿关闭。`;
    };
    const worker = async () => {
      while (i < files.length) {
        const [path, size] = files[i++];
        if (!have.has(path)) {
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const res = await fetch(path);
              if (!res.ok) throw new Error(String(res.status));
              await cache.put(path, res);
              break;
            } catch {
              if (attempt === 2) failed++;
              else await new Promise((r) => setTimeout(r, 1000));
            }
          }
        }
        done++; doneBytes += size;
        if (done % 10 === 0 || done === files.length) show();
      }
    };
    show();
    await Promise.all(Array.from({ length: 8 }, worker));
    if (failed) {
      $("offlineMsg").textContent = `${failed} files didn't download. Check the internet and tap the button again to finish.`;
    } else {
      if (bookId === "all") {
        localStorage.setItem("bb.offline", JSON.stringify({ at: Date.now(), bytes: total }));
        localStorage.setItem("bb.offlineVoices", JSON.stringify(state.books.map((b) => b.id)));
      } else if (bookId) localStorage.setItem("bb.offlineVoices", JSON.stringify([...new Set([...voiceBooks(), bookId])].sort((a, b) => a - b)));
      else localStorage.setItem("bb.offline", JSON.stringify({ at: Date.now(), bytes: total }));
      ok = true;
      toast(bookId && bookId !== "all" ? `${bookById(bookId).en} voices saved 已保存` : "Ready to use offline 已可离线使用");
    }
  } catch {
    $("offlineMsg").textContent = "Couldn't finish saving. Check the internet and try again.";
  } finally {
    offlineBusy = false;
    $("offlineAll").disabled = $("offlineVoice").disabled = $("offlineEverything").disabled = false;
    $("offlineProg").hidden = true;
    if (ok) renderOffline();
  }
}
async function removeOffline() {
  if (!confirm("Remove the offline copy from this device? The app will need internet again.")) return;
  await caches.delete(OFFLINE_CACHE);
  localStorage.removeItem("bb.offline");
  localStorage.removeItem("bb.offlineVoices");
  renderOffline();
  toast("Offline copy removed");
}
function openAbout(scrollToOffline) {
  const d = $("about");
  if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
  renderOffline();
  if (scrollToOffline) $("offlineHead").scrollIntoView({ block: "start" });
}

/* ---------------- init ---------------- */
async function init() {
  state.books = await (await fetch("data/books.json")).json();
  try {
    const a = await (await fetch("data/audio.json", { cache: "no-cache" })).json();
    audioBooks = a.en || []; audioChapters = a.ch || {};
  } catch {}
  normName = buildAliases();
  $("bookSel").innerHTML = state.books.map((b) => `<option value="${b.id}">${esc(b.en)} ${esc(b.zh)}</option>`).join("");

  store = await createStore((notes) => {
    state.notes = notes;
    if (!$("drawer").hidden) renderNotes();
    // refresh note dots without re-rendering text
    const noted = notedVerses(state.book, state.view ? -1 : state.ch);
    document.querySelectorAll(".verse").forEach((el) => {
      const c = +el.dataset.c, v = +el.dataset.v;
      const has = state.view ? notedVerses(state.book, c).has(v) : noted.has(v);
      const num = el.querySelector(".vnum");
      if (has !== !!num.querySelector(".dot")) num.innerHTML = `${c}:${v}` + (has ? '<span class="dot" title="Has notes"></span>' : "");
    });
  });
  store.onAuth((u) => { updateAuthUI(); if (u && !$("drawer").hidden && !$("nId").value) resetForm(); });
  updateAuthUI();

  $("goForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const r = parseRef($("refInput").value);
    if (r) { go(r); $("refInput").blur(); } else toast("Try something like “Genesis 1:3-5”");
  });
  $("bookSel").addEventListener("change", (e) => go({ b: +e.target.value, c1: 1, c2: 1 }));
  $("chSel").addEventListener("change", (e) => go({ b: state.book, c1: +e.target.value, c2: +e.target.value }));
  $("langSeg").addEventListener("click", (e) => {
    const l = e.target.closest("button")?.dataset.lang;
    if (!l) return;
    state.lang = l; localStorage.setItem("bb.lang", l);
    $("reader").className = `card lang-${l}`; syncPickers();
    if (tts.playing) startSpeech();
  });
  for (const [id, d] of [["prevCh", -1], ["nextCh", 1], ["prevCh2", -1], ["nextCh2", 1]]) $(id).addEventListener("click", () => step(d));
  $("verses").addEventListener("click", onVerseClick);

  $("selRange").addEventListener("click", () => setRangeMode(!state.rangeMode));
  $("selClear").addEventListener("click", () => { setRangeMode(false); state.sel = null; state.anchor = null; document.querySelectorAll(".verse.sel").forEach((x) => x.classList.remove("sel")); updateSelBar(); });
  $("selOnly").addEventListener("click", () => { state.view = { ...state.sel }; render(); });
  $("selRead").addEventListener("click", startSpeech);
  $("selNote").addEventListener("click", () => openDrawer(refText(state.sel)));
  $("selCopy").addEventListener("click", async () => { await navigator.clipboard.writeText(await selectedText()); toast("Copied 已复制"); });

  $("picBtn").addEventListener("click", () => { document.body.classList.add("peek"); toast("Tap anywhere to return 点击返回"); });
  $("bg").addEventListener("click", () => document.body.classList.remove("peek"));
  $("readBtn").addEventListener("click", () => (tts.playing ? stopSpeech() : startSpeech()));
  $("ttsPlay").addEventListener("click", togglePause);
  $("ttsStop").addEventListener("click", stopSpeech);
  for (const [id, key] of [["rateEn", "bb.rateEn"], ["rateZh", "bb.rateZh"]]) {
    const saved = localStorage.getItem(key);
    if (saved) $(id).value = saved;
    $(id).addEventListener("change", (e) => {
      localStorage.setItem(key, e.target.value);
      // restart the verse being read so the new speed is heard straight away
      const it = tts.playing && tts.queue[tts.i];
      if (it && id === "rateEn" && hasRecording(it) && !it.noAudio && tts.audio) {
        tts.audio.playbackRate = audioRate();
      } else if (it && (it.lang === "en") === (id === "rateEn")) {
        tts.utter = null; tts.paused = false; $("ttsPlay").textContent = "⏸";
        synth.cancel();
        setTimeout(speakNext, 120);
      }
      toast(`Speed ${(+e.target.value).toFixed(2)}×`);
    });
  }
  $("voiceEn").addEventListener("change", (e) => localStorage.setItem("bb.vEn", e.target.value));
  $("voiceZh").addEventListener("change", (e) => localStorage.setItem("bb.vZh", e.target.value));
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

  $("notesBtn").addEventListener("click", () => { if ($("drawer").hidden) { openDrawer(); if (!$("nId").value) resetForm(); } else $("drawer").hidden = true; });
  $("drawerClose").addEventListener("click", () => ($("drawer").hidden = true));
  $("noteForm").addEventListener("submit", saveNote);
  $("nCancel").addEventListener("click", resetForm);
  for (const id of ["qText", "qTeacher", "qLesson", "qFrom", "qTo"]) $(id).addEventListener("input", renderNotes);
  $("qThisCh").addEventListener("click", (e) => { e.target.classList.toggle("on"); e.target.style.fontWeight = e.target.classList.contains("on") ? 700 : ""; renderNotes(); });
  $("qReset").addEventListener("click", () => { for (const id of ["qText", "qTeacher", "qLesson", "qFrom", "qTo"]) $(id).value = ""; $("qThisCh").classList.remove("on"); $("qThisCh").style.fontWeight = ""; renderNotes(); });
  $("noteList").addEventListener("click", onNoteListClick);
  $("exportBtn").addEventListener("click", exportNotes);
  $("aboutBtn").addEventListener("click", () => openAbout(false));
  $("offlinePill").addEventListener("click", () => openAbout(true));
  $("offlineAll").addEventListener("click", () => makeOffline(null));
  $("offlineVoice").addEventListener("click", () => makeOffline(+$("offlineBook").value));
  $("offlineEverything").addEventListener("click", () => makeOffline("all"));
  $("offlineRemove").addEventListener("click", removeOffline);
  renderOffline();
  $("about").addEventListener("click", (e) => { if (e.target === $("about")) $("about").close(); });
  $("gateSignIn").addEventListener("click", async () => {
    try { await store.signIn(); } catch (e) { toast("Sign-in failed: " + (e.code || e.message)); }
  });
  $("authBtn").addEventListener("click", async () => {
    try { store.user ? await store.signOut() : await store.signIn(); }
    catch (e) { toast("Sign-in failed: " + (e.code || e.message)); }
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.matches("input, textarea, select")) return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
    if (e.key === "Escape") { $("drawer").hidden = true; $("selClear").click(); }
  });
  window.addEventListener("hashchange", () => { const r = parseRef(decodeURIComponent(location.hash.slice(1))); if (r) go(r); });

  const start = parseRef(decodeURIComponent(location.hash.slice(1))) || parseRef("Genesis 1");
  go(start);

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
    // when a new version takes over, reload once so the phone shows it
    let reloaded = !navigator.serviceWorker.controller; // first visit: nothing old to replace
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded && navigator.serviceWorker.controller) { reloaded = true; location.reload(); } });
  }
}

init();
