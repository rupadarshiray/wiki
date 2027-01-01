const siteRoot = document.documentElement.dataset.base || "/";
const notePath = id => siteRoot + id + (siteRoot === "/" ? "" : "/");
const pathId = path => path.startsWith(siteRoot)
  ? path.slice(siteRoot.length).replace(/\/$/, "") : "";
const $ = (s) => document.querySelector(s);
const graph = JSON.parse($("#graph").textContent);
const nodes = new Map(graph.map((n) => [n.id, n]));
const nav = $("#parent-graph"),
  search = $("#note-search"),
  stack = $("#stack");
const mobile = matchMedia("(max-width:800px)");
const panels = () => [...stack.children];
const idOf = (p) => p.dataset.id;
const titleOf = (p) =>
  nodes.get(idOf(p))?.title || p.querySelector("h1").textContent;
const edges = graph.flatMap((n) => n.parents.map((p) => [p.id, n.id]));
const neighbors = new Map(graph.map((n) => [n.id, new Set()]));
for (const [a, b] of edges) {
  neighbors.get(a).add(b);
  neighbors.get(b).add(a);
}
const svg = (tag, attrs, parent) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
  parent.append(el);
  return el;
};
// Render labels as wrapping HTML. Draw edges between their measured anchors.
const chart = nav;
const layer = svg("svg", { class: "connections", "aria-hidden": "true" }, nav);
const marker = svg(
  "marker",
  {
    id: "arrow",
    orient: "auto",
    markerWidth: 8,
    markerHeight: 8,
    refX: 7,
    refY: 4,
    markerUnits: "userSpaceOnUse",
  },
  svg("defs", {}, layer),
);
svg("path", { d: "M0 0L8 4L0 8Z", fill: "#5b94d1" }, marker);
const anchors = new Map(),
  seen = new Set();
let active = "";
function addNode(id, group) {
  const n = nodes.get(id),
    a = document.createElement("a");
  a.href = notePath(id);
  a.dataset.id = id;
  a.title = n.title;
  const dot = document.createElement("span");
  dot.className = "dot";
  const label = document.createElement("span");
  label.textContent = n.status ? `[${n.status}] ${n.title}` : n.title;
  a.append(dot, label);
  a.onmouseenter = a.onfocus = () => highlight(id);
  a.onmouseleave = a.onblur = () => highlight(active);
  group.append(a);
  anchors.set(id, dot);
}
const map = document.createElement("div");
map.className = "map";
nav.append(map);
for (const { id } of graph) {
  if (!neighbors.get(id).size || seen.has(id)) continue;
  const component = [id];
  seen.add(id);
  for (const u of component)
    for (const v of neighbors.get(u))
      if (!seen.has(v)) {
        component.push(v);
        seen.add(v);
      }
  component.sort(
    (a, b) => nodes.get(a).parents.length - nodes.get(b).parents.length,
  );
  const group = document.createElement("div");
  group.className = component.length > 2 ? "cluster branching" : "cluster";
  map.append(group);
  for (const key of component) addNode(key, group);
}
const singles = graph.filter((n) => !seen.has(n.id));
if (singles.length) {
  const group = document.createElement("div");
  group.className = "singles";
  map.append(group);
  for (const n of singles) addNode(n.id, group);
}
const curves = edges.map(([a, b]) =>
  svg(
    "path",
    {
      class: "edge",
      "marker-end": "url(#arrow)",
      "data-from": a,
      "data-to": b,
    },
    layer,
  ),
);
function drawGraph() {
  const box = map.getBoundingClientRect();
  if (!box.width) return;
  layer.style.height = box.height + "px";
  const pos = new Map();
  for (const [id, anchor] of anchors) {
    const r = anchor.getBoundingClientRect();
    pos.set(id, [r.x - box.x + r.width / 2, r.y - box.y + r.height / 2]);
  }
  edges.forEach(([a, b], i) => {
    const [x, y] = pos.get(a),
      [u, v] = pos.get(b);
    const dx = u - x,
      dy = v - y,
      len = Math.hypot(dx, dy) || 1;
    const reciprocal = nodes.get(a).parents.some((p) => p.id === b);
    const bend = reciprocal ? 30 : 0;
    const cx = (x + u) / 2 - (dy / len) * bend;
    const cy =
      (Math.abs(dy) > 20 && Math.abs(dx) > 20 && !bend
        ? y + dy * 0.05
        : (y + v) / 2) +
      (dx / len) * bend;
    const end = Math.hypot(u - cx, v - cy) || 1;
    curves[i].setAttribute(
      "d",
      a === b
        ? "M" + (x - 4) + " " + y + "c-45 -30 45 -30 12 -3"
        : "M" +
            x +
            " " +
            y +
            " Q" +
            cx +
            " " +
            cy +
            " " +
            (u - (12 * (u - cx)) / end) +
            " " +
            (v - (12 * (v - cy)) / end),
    );
  });
}
new ResizeObserver(drawGraph).observe(map);
document.fonts.ready.then(drawGraph);
function highlight(id) {
  for (const path of curves)
    path.classList.toggle(
      "lit",
      [path.dataset.from, path.dataset.to].includes(id),
    );
  for (const [key, anchor] of anchors)
    anchor.parentElement.classList.toggle(
      "neighbor",
      neighbors.get(id)?.has(key) ?? false,
    );
}
search.oninput = () => {
  const query = search.value.trim().toLowerCase();
  for (const a of chart.querySelectorAll("a"))
    a.classList.toggle(
      "dim",
      ![nodes.get(a.dataset.id).title, a.title]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  chart.querySelector("a:not(.dim)")?.scrollIntoView({ block: "nearest" });
};
search.onkeydown = (e) => {
  if (e.key === "Enter")
    chart
      .querySelector("a:not(.dim)")
      ?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
};
const body = document.body;
function setRail(show) {
  body.classList.toggle("graph-open", show);
  body.classList.toggle("graph-closed", !show);
}
$("#toggle").onclick = () => setRail(true);
$("#hide").onclick = () => setRail(false);
const handle = $("#resize");
function resizeRail(px) {
  const width = Math.min(Math.max(315, px), Math.min(innerWidth * 0.55, 750));
  body.style.setProperty("--rail-width", width + "px");
  handle.setAttribute("aria-valuemin", 315);
  handle.setAttribute(
    "aria-valuemax",
    Math.round(Math.min(innerWidth * 0.55, 750)),
  );
  handle.setAttribute("aria-valuenow", Math.round(width));
}
handle.onpointerdown = (e) => {
  handle.setPointerCapture(e.pointerId);
  body.classList.add("resizing");
};
handle.onpointermove = (e) => {
  if (handle.hasPointerCapture(e.pointerId)) resizeRail(e.clientX);
};
handle.onlostpointercapture = () => body.classList.remove("resizing");
handle.ondblclick = () => body.style.removeProperty("--rail-width");
handle.onkeydown = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.key))
    resizeRail($("#rail").offsetWidth + (e.key === "ArrowLeft" ? -24 : 24));
};
function focusNote(panel) {
  body.classList.toggle("focus-mode", !!panel);
  for (const p of panels()) {
    const focused = p === panel;
    p.classList.toggle("focused", focused);
    const button = p.querySelector(".expand");
    if (!button) continue;
    button.title = focused ? "Restore stack" : "Full width";
    button.setAttribute("aria-label", button.title);
    button
      .querySelector("use")
      ?.setAttribute("href", focused ? "#contract" : "#expand");
  }
  refresh();
  reveal(panel || panels().find((p) => idOf(p) === active) || stack.firstElementChild, true);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (body.classList.contains("focus-mode")) focusNote(null);
    else body.classList.remove("graph-open");
  }
  if (e.key === "/" && document.activeElement !== search) {
    e.preventDefault();
    if (body.classList.contains("focus-mode")) focusNote(null);
    setRail(true);
    search.focus();
  }
});
const paneWidth = Number(stack.dataset.paneWidth);
const cache = new Map();
let revision = 0;
// Handle toolbar clicks for both initial and dynamically loaded panels.
// The template can omit individual buttons without interrupting layout.
stack.addEventListener("click", (event) => {
  const button = event.target.closest(".bar button, button.spine");
  const panel = button?.closest(".panel");
  if (!panel) return;
  if (button.matches(".close")) closeNote(panel);
  else if (button.matches(".expand"))
    focusNote(panel.classList.contains("focused") ? null : panel);
  else if (button.matches(".prev")) history.back();
  else if (button.matches(".forward")) history.forward();
  else if (button.matches(".spine")) reveal(panel);
});

function refresh() {
  const list = panels();
  const gap = mobile.matches
    ? 0
    : Math.min(36, (stack.clientWidth * 0.2) / Math.max(1, list.length - 1));
  // Reserve room for the older title strips before sizing the two visible notes.
  const space = stack.clientWidth - gap * Math.max(0, list.length - 2);
  const width = mobile.matches || !paneWidth
    ? (space >= 860 ? space / 2 : space - gap)
    : Math.min(paneWidth, space - gap);
  stack.style.setProperty("--column", width + "px");

  list.forEach((p, i) => {
    p.style.setProperty("--offset", gap * i + "px");
    for (const a of p.querySelectorAll('main a[href^="/"]'))
      a.classList.toggle("next", pathId(a.pathname) === list[i + 1]?.dataset.id);
  });
  document.title = (list.map(titleOf).join(" | ") || "Math wiki") + " · ℝ²";
  for (const a of chart.querySelectorAll("a"))
    a.classList.toggle(
      "open",
      list.some((p) => idOf(p) === a.dataset.id),
    );
}
function folding() {
  const list = panels();
  list.forEach((p, i) => {
    if (body.classList.contains("focus-mode")) {
      p.classList.remove("folded");
      return;
    }
    const dx =
      list[i + 1]?.getBoundingClientRect().left -
      p.getBoundingClientRect().left;
    p.classList.toggle("folded", dx <= 37);
  });
}
stack.onscroll = folding;
function reveal(p, instant = false) {
  active = p?.dataset.id || "";
  if (!p) {
    for (const a of chart.querySelectorAll(".active")) a.classList.remove("active");
    highlight(active);
    return;
  }
  const list = panels(),
    i = list.indexOf(p);
  const offset = parseFloat(p.style.getPropertyValue("--offset")) || 0;
  stack.scrollTo({
    left:
      list
        .slice(0, i)
        .reduce((sum, item) => sum + item.getBoundingClientRect().width, 0) -
      offset,
    behavior:
      instant || matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
  });
  for (const a of chart.querySelectorAll("a"))
    a.classList.toggle("active", a.dataset.id === active);
  highlight(active);
  folding();
}
function closeNote(panel) {
  ++revision;
  const current = panels().find(p => idOf(p) === active);
  const next = current && current !== panel
    ? current
    : panel.nextElementSibling || panel.previousElementSibling;
  window.MathJax?.typesetClear?.([panel]);
  panel.remove();
  if (body.classList.contains("focus-mode")) focusNote(null);
  record();
  refresh();
  reveal(next, true);
}

function record(hash = "") {
  const list = panels();
  const url = new URL(siteRoot, location.origin);
  // Keep a direct note URL only while that note is still first.
  if (list.length && pathId(location.pathname) === idOf(list[0])) {
    url.pathname = notePath(idOf(list.shift()));
  }
  for (const p of list)
    url.searchParams.append("stackedNotes", idOf(p));
  url.hash = hash;
  history.pushState(null, "", url);
}
function jump(p, hash) {
  if (!p || !hash) return;
  const name = decodeURIComponent(hash.slice(1));
  const target = [...p.querySelectorAll("[id]")].find((t) => t.id === name);
  if (target)
    p.querySelector("main").scrollTop +=
      target.getBoundingClientRect().top - p.querySelector("main").getBoundingClientRect().top - 80;
}
async function restore(ids, hash = "", push = false) {
  if (body.classList.contains("focus-mode")) focusNote(null);
  const ticket = ++revision;
  const wanted = [...new Set(ids.filter(id => nodes.has(id)))];
  let i = 0;
  while (i < wanted.length && stack.children[i]?.dataset.id === wanted[i]) i++;
  const incoming = await Promise.all(
    wanted.slice(i).map(async (id) => {
      if (!cache.has(id)) {
        const response = await fetch(notePath(id));
        if (!response.ok) throw Error("Note unavailable");
        cache.set(id, await response.text());
      }
      const panel = new DOMParser()
        .parseFromString(cache.get(id), "text/html")
        .querySelector(".panel");
      return panel;
    }),
  );
  if (ticket !== revision) return;
  for (const p of panels().slice(i)) {
    window.MathJax?.typesetClear?.([p]);
    p.remove();
  }
  stack.append(...incoming);
  if (push) record(hash);
  refresh();
  const last = stack.lastElementChild;
  reveal(last, !push);
  if (incoming.length && window.MathJax?.typesetPromise)
    await MathJax.typesetPromise(incoming);
  if (ticket === revision) jump(last, hash);
}
document.addEventListener("click", (e) => {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest("a[href]");
  if (!a) {
    if (!e.target.closest("aside,#toggle"))
      document.body.classList.remove("graph-open");
    return;
  }
  if (a.matches(".fn-ref a, .fn-back")) {
    e.preventDefault();
    const panel = a.closest(".panel");
    const target = panel.querySelector(a.hash);
    if (target) {
      for (let el = target.parentElement; el && el !== panel; el = el.parentElement)
        if (el.tagName === "DETAILS") el.open = true;
      reveal(panel);
      jump(panel, a.hash);
      (target.querySelector("a:not(.fn-back)") || target).focus({preventScroll:true});
    }
    return;
  }
  const dest = new URL(a.getAttribute("href"), location.href);
  const id = pathId(dest.pathname);
  if (
    dest.origin !== location.origin ||
    !nodes.has(id)
  )
    return;
  e.preventDefault();
  document.body.classList.remove("graph-open");
  const list = panels(),
    existing = list.find((p) => idOf(p) === id);
  if (existing) {
    if (
      body.classList.contains("focus-mode") &&
      !existing.classList.contains("focused")
    )
      focusNote(null);
    revision++;
    reveal(existing);
    jump(existing, dest.hash);
    return;
  }
  const source = a.closest(".panel");
  const keep = source ? list.slice(0, list.indexOf(source) + 1) : list;
  restore([...keep.map(idOf), id], dest.hash, true).catch(() =>
    location.assign(dest),
  );
});
function fromURL() {
  restore(
    [pathId(location.pathname), ...new URL(location.href).searchParams.getAll("stackedNotes")],
    location.hash,
  );
}
window.addEventListener("popstate", fromURL);
new ResizeObserver(() => {
  refresh();
  reveal(panels().find((p) => idOf(p) === active) || stack.firstElementChild, true);
}).observe(stack);
window.addEventListener("load", fromURL);
let version;
if (siteRoot === "/") setInterval(async () => {
  try {
    const v = await (await fetch("/version")).text();
    if (version && version !== v) location.reload();
    version = v;
  } catch {}
}, 1800);
