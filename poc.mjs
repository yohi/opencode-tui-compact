function cleanText(value) {
  return typeof value === "string" ? value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 160) : "";
}

const metricKeys = Object.freeze(["elapsed", "context", "variant"]);

/** Invalid/unknown options preserve the existing display; diagnostics ignores styling. */
export function displayOptions(options = {}) {
  const value = options.diagnostics !== true && options.display &&
    typeof options.display === "object" && !Array.isArray(options.display) ? options.display : {};
  const enabled = key => !(Object.hasOwn(value, key) && value[key] === false);
  const order = Object.hasOwn(value, "metricOrder") ? value.metricOrder : undefined;
  const validOrder = Array.isArray(order) && order.length === metricKeys.length &&
    new Set(order).size === metricKeys.length && metricKeys.every(key => order.includes(key));
  return {
    agent: enabled("agent"), provider: enabled("provider"),
    elapsed: enabled("elapsed"), context: enabled("context"), variant: enabled("variant"),
    model: Object.hasOwn(value, "model") && value.model === "id" ? "id" : "name",
    metricOrder: validOrder ? [...order] : [...metricKeys],
    colors: options.diagnostics !== true && options.statusColors === true,
  };
}

export function statusTone(status, colors) {
  if (colors !== true) return "muted";
  return status === "running" ? "success" : status === "idle" ? "muted" : "info";
}

export function contextTone(metrics, colors) {
  const p = metrics?.percent;
  if (colors !== true || !Number.isSafeInteger(metrics?.tokens) || metrics.tokens <= 0 ||
      typeof p !== "number" || !Number.isFinite(p) || p < 0) return "muted";
  return p >= 95 ? "error" : p >= 80 ? "warning" : "success";
}

/** Theme colors are read at render time; never substitute a hard-coded palette. */
export function toneColor(theme, tone) {
  const text = theme.text;
  switch (tone) {
    case "success": return text.feedback?.success?.base ?? text.muted;
    case "warning": return text.feedback?.warning?.base ?? text.muted;
    case "error": return text.feedback?.error?.base ?? text.muted;
    case "info": return text.feedback?.info?.base ?? text.muted;
    default: return text.muted;
  }
}

export function modelStatusParts(messages, models, status, agent, options = {}) {
  const display = displayOptions(options);
  const msg = messages.findLast(item => item.type === "assistant");
  const provider = cleanText(msg?.model?.providerID);
  const id = cleanText(msg?.model?.id);
  const state = status === "running" ? "Running" : status === "idle" ? "Idle" : "Unknown";
  const rawAgent = cleanText(msg?.agent) || cleanText(agent);
  const agentName = rawAgent ? rawAgent[0].toUpperCase() + rawAgent.slice(1) : "";
  const parts = [state, display.agent ? agentName : ""].filter(Boolean);
  if (!provider || !id) {
    parts.push("Model: pending");
  } else {
    const model = models?.find(item => item.providerID === msg.model.providerID && item.id === msg.model.id);
    const name = display.model === "name" ? cleanText(model?.name) : "";
    const label = display.provider
      ? (name ? `${name} (${provider})` : `${provider}/${id}`)
      : (name || id);
    // Latest observed assistant model, never a prediction of the next call.
    parts.push(`${status === "idle" ? "Last: " : ""}${label}`);
  }
  return {state, tone: statusTone(status, display.colors), detail: parts.slice(1).map(part => ` · ${part}`).join("")};
}

export function isSupportedHostVersion(version) {
  return version === "2.3.2" || version === "2.5.1";
}

export function modelLabel(messages, models, status, agent, options = {}) {
  const p = modelStatusParts(messages, models, status, agent, options);
  return p.state + p.detail;
}

/** Metrics are opt-in, and a fully disabled metric selection consumes no row. */
export function showSessionMetrics(options = {}) {
  if (options.metrics !== true || options.diagnostics === true) return false;
  const d = displayOptions(options);
  return metricKeys.some(key => d[key]);
}

/**
 * Only plugin-owned layout is adaptive. Unknown geometry, diagnostics, and
 * non-boolean opt-ins preserve the original layout. Thresholds are render rows
 * (not screen pixels, child count, or the marker's changing own height).
 */
export function statusLayout(options = {}, rows) {
  const normal = {bottom: resolveMode(options) === "dense" ? 0 : 1, metrics: showSessionMetrics(options)};
  if (options.adaptive !== true || options.diagnostics === true ||
      !Number.isSafeInteger(rows) || rows <= 0 || rows > 20) return normal;
  return {bottom: 0, metrics: normal.metrics && rows > 12};
}

/**
 * Observe the pinned OpenTUI renderer's accepted geometry. Register before
 * reading initial height so resize between mount and first read is not lost.
 * The caller owns cleanup; the callback never mutates native renderer layout.
 */
export function observeRenderRows(renderer, update) {
  const sync = () => update(renderer.height);
  renderer.on("resize", sync);
  try {
    sync();
  } catch (error) {
    renderer.removeListener("resize", sync);
    throw error;
  }
  return () => renderer.removeListener("resize", sync);
}

const validTimestamp = value => Number.isSafeInteger(value) && value > 0;

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = seconds % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${rest}s`;
  return `${rest}s`;
}

/** Host execution timestamps, not pane mount time or cumulative session age. */
export function executionLabel(time, status, now) {
  const busy = time?.busy;
  const idle = time?.idle;
  if (!validTimestamp(busy) || !validTimestamp(now) || busy > now) return undefined;
  if (idle !== undefined && (!validTimestamp(idle) || idle > now)) return undefined;
  if (status === "running") {
    // Status may arrive before the new busy timestamp is synced.
    if (idle !== undefined && idle >= busy) return undefined;
    return `Run ${formatDuration(now - busy)}`;
  }
  if (status === "idle" && idle !== undefined && idle >= busy) {
    return `Last run ${formatDuration(idle - busy)}`;
  }
  return undefined;
}

/**
 * Pinned OpenCode 2.3.2 context calculation: last assistant with reported usage
 * after completed compaction and before revert. Do not attribute a previous
 * model's usage to the latest observed assistant model. No cumulative totals.
 */
export function observedModelMetrics(messages, models, boundary) {
  if (!Array.isArray(messages)) return {};
  const end = boundary === undefined ? messages.length :
    messages.findIndex(item => item.id === boundary);
  if (end < 0) return {};
  const latestIndex = messages.findLastIndex(item => item.type === "assistant");
  if (latestIndex < 0 || latestIndex >= end) return {};
  const latest = messages[latestIndex];
  const provider = latest.model?.providerID;
  const id = latest.model?.id;
  if (!cleanText(provider) || !cleanText(id)) return {};
  const variant = cleanText(latest.model.variant).slice(0, 32) || undefined;
  const compaction = messages.findLastIndex((item, i) =>
    i < end && item.type === "compaction" && item.status === "completed");
  const last = messages.findLast((item, i) =>
    i > compaction && i < end && item.type === "assistant" && item.tokens !== undefined);
  if (!last || last.model?.providerID !== provider || last.model?.id !== id) return {variant};
  const u = last.tokens;
  const values = [u?.input, u?.output, u?.reasoning, u?.cache?.read, u?.cache?.write];
  if (!values.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0)) return {variant};
  const tokens = values.reduce((sum, n) => sum + n, 0);
  if (!Number.isSafeInteger(tokens) || tokens <= 0) return {variant};
  const limit = models?.find(m => m.providerID === provider && m.id === id)?.limit?.context;
  const percent = Number.isSafeInteger(limit) && limit > 0
    ? Math.round((tokens / limit) * 100) : undefined;
  return {variant, tokens, percent};
}

export function sessionMetricParts(execution, metrics = {}, options = {}) {
  const d = displayOptions(options);
  const context = metrics.tokens === undefined ? "Ctx last —" :
    metrics.percent === undefined ? `Ctx last ${metrics.tokens.toLocaleString("en-US")}t` :
      `Ctx last ${metrics.percent}%`;
  const fields = {
    elapsed: {text: execution ?? "Run —", tone: "muted"},
    context: {text: context, tone: contextTone(metrics, d.colors)},
    variant: {text: `Var ${metrics.variant ?? "—"}`, tone: "muted"},
  };
  return d.metricOrder.filter(key => d[key]).map(key => fields[key]);
}

export function formatSessionMetrics(execution, metrics = {}, options = {}) {
  return sessionMetricParts(execution, metrics, options).map(part => part.text).join(" · ");
}

function headerLabels(node, isBox, isText, depth = 0) {
  if (depth > 3) return [];
  if (isText(node)) return [typeof node.plainText === "string" ? node.plainText.trim() : ""];
  if (!isBox(node)) return [];
  return node.getChildren().flatMap(child => headerLabels(child, isBox, isText, depth + 1));
}

function inspectComposer(anchor, isBox, isText, isScroll = () => false, hostVersion = "2.3.2") {
  if (!isSupportedHostVersion(hostVersion)) return {stage:"unsupported-host"};
  const parent = anchor?.parent;
  if (!anchor) return {stage:"anchor-missing"};
  if (!parent || typeof parent.getChildren !== "function") return {stage:"parent-missing"};
  const siblings = parent.getChildren();
  const index = siblings.indexOf(anchor);
  if (index < 0) return {stage:"anchor-not-in-parent"};
  const outer = siblings[index + 1];
  if (!isBox(outer)) return {stage:"next-sibling-not-box"};
  if (outer.visible !== true) return {stage:"outer-hidden"};
  const outerChildren = outer.getChildren();
  if (outerChildren.length !== 1 || !isBox(outerChildren[0])) return {stage:"outer-children"};
  const inner = outerChildren[0];
  const innerChildren = inner.getChildren();
  if (innerChildren.length !== 1 || !isBox(innerChildren[0])) return {stage:"inner-children"};
  const stack = innerChildren[0];
  const children = stack.getChildren();
  if (children.length < 2 || !isBox(children[0])) return {stage:"stack-children"};
  const fingerprint = headerLabels(children[0], isBox, isText).join("|");
  const childCounts = {
    "2.3.2": {
      "Subagents|Shell|esc": 4,
      "Subagents|Shell|Terminals|esc": 5,
    },
    "2.5.1": {
      // Child-only composition omits the Scripts label but retains its
      // fixed JSX slot. The conditional Terminals Show also occupies one
      // slot whether registered or not.
      "Subagents|Shell|esc": 6,
      "Subagents|Shell|Terminals|esc": 6,
    },
  };
  const expectedChildren = childCounts[hostVersion][fingerprint];
  if (!expectedChildren) return {stage:"header-fingerprint"};
  if (children.length !== expectedChildren) return {stage:"stack-child-count"};
  // The header is immediately followed by Subagents. Every remaining
  // tab position is an inactive placeholder when Subagents is active.
  const candidate = children[1];
  const footer = children.at(-1);
  const inactive = children.slice(2,-1);
  let list;
  if (isScroll(candidate) && candidate.visible === true &&
      isBox(footer) && footer.visible === true && footer.primaryAxis === "row" &&
      inactive.every(node => node?.visible === false)) {
    list = candidate;
  }
  return {stage:"match",target:{outer,inner,stack,list,listHeight:list ? compactListHeight(list) : undefined}};
}

export function compactListHeight(list) {
  // One row per entry in the pinned SubagentsTab, including its empty fallback.
  // Keep the host's five-row cap for larger lists and preserve native scrolling.
  return Math.max(1, Math.min(5, list.getChildren().filter(node => node.visible === true).length));
}

export function findComposer(anchor, isBox, isText, isScroll, hostVersion = "2.3.2") {
  return inspectComposer(anchor, isBox, isText, isScroll, hostVersion).target;
}

/**
 * Adapt only the already matched active Subagents list. Do not broaden the
 * matcher or use the status marker's own height as feedback. The separate
 * opt-in preserves existing adaptive status behavior.
 */
export function planComposer(target, mode, options = {}, rows) {
  const normal = {target, mode};
  if (options.adaptiveComposer !== true || options.diagnostics === true ||
      !Object.hasOwn(profiles, mode) || !target?.list ||
      !Number.isSafeInteger(rows) || rows <= 0 || rows > 20) return normal;
  const cap = rows <= 12 ? 1 : 3;
  return {
    target: {...target, listHeight: Math.min(target.listHeight, cap)},
    mode: rows <= 12 ? "dense" : mode,
  };
}

// Target identity alone is insufficient: height changes can alter the
// effective preset without changing the list height (e.g. a single entry).
export function sameComposerPlan(previous, next) {
  return !!previous && !!next && sameComposer(previous.target, next.target) &&
    previous.mode === next.mode && previous.target.listHeight === next.target.listHeight;
}

export function sameComposer(a,b) {
  return !!a && !!b && a.outer === b.outer && a.inner === b.inner &&
    a.stack === b.stack && a.list === b.list;
}

const knownLabels = new Set(["Subagents","Shell","Terminals","esc","No active subagents","No inactive subagents"]);
const knownKinds = new Set(["BoxRenderable","TextRenderable","ScrollBoxRenderable","TextNodeRenderable","RootTextNodeRenderable","TextBufferRenderable","SlotRenderable","LayoutRenderable"]);
function allowedLabel(value) {
  if (typeof value !== "string") return "unavailable";
  const text = value.trim();
  return knownLabels.has(text) ? text : text === "" ? "empty" : "other";
}
function dimension(value) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1000000 ? value : null;
}

// Bounded snapshot around our own marker. Never serialize arbitrary nodes.
export function diagnoseComposer(anchor, isBox, isText, hostVersion = "2.3.2") {
  let matchStage;
  try { matchStage = inspectComposer(anchor, isBox, isText, undefined, hostVersion).stage; }
  catch { matchStage = "inspection-error"; }
  const result = {schema:1,matchStage,ancestors:[],truncated:false};
  let budget = 160;
  const visited = new Set();
  function describe(node, depth) {
    if (!node || budget <= 0 || visited.has(node)) {
      result.truncated = true;
      return null;
    }
    budget--;
    visited.add(node);
    const kind = node.constructor?.name;
    const entry = {
      kind:knownKinds.has(kind) ? kind : isText(node) ? "text" : isBox(node) ? "box" : "other",
      anchor:node === anchor,
      visible:typeof node.visible === "boolean" ? node.visible : null,
      x:dimension(node.x),y:dimension(node.y),
      width:dimension(node.width),height:dimension(node.height),
      axis:["row","column"].includes(node.primaryAxis) ? node.primaryAxis : null,
    };
    if (isText(node)) {
      try {
        const size = node.textLength;
        if (typeof size === "number" && size > 64) {
          entry.chunksLabel = entry.plainLabel = "other";
        } else {
          const chunks = node.chunks;
          entry.chunksLabel = Array.isArray(chunks) && chunks.length <= 16
            ? allowedLabel(chunks.map(chunk => chunk.text).join("")) : "unavailable";
          entry.plainLabel = allowedLabel(node.plainText);
        }
      } catch { entry.textRead = "unavailable"; }
      return entry;
    }
    if (typeof node.getChildren !== "function") return entry;
    const children = node.getChildren();
    entry.childCount = children.length;
    if (depth <= 0) {
      if (children.length) result.truncated = true;
      return entry;
    }
    if (children.length > 12) result.truncated = true;
    entry.children = [];
    for (const child of children.slice(0,12)) {
      if (budget <= 0) { result.truncated = true; break; }
      entry.children.push(describe(child, depth-1));
    }
    return entry;
  }
  try {
    let child = anchor;
    const seenParents = new Set();
    for (let level=0; level<3 && child?.parent; level++) {
      const parent = child.parent;
      if (seenParents.has(parent) || typeof parent.getChildren !== "function") break;
      seenParents.add(parent);
      const siblings = parent.getChildren();
      const index = siblings.indexOf(child);
      const neighborhood = {level,childIndex:index,childCount:siblings.length,siblings:[]};
      result.ancestors.push(neighborhood);
      if (index < 0) break;
      // Prefer subsequent siblings; do not walk conversation above the marker.
      for (let i=index; i<Math.min(index+7,siblings.length); i++) {
        if (budget <= 0) { result.truncated = true; break; }
        neighborhood.siblings.push({offset:i-index,tree:describe(siblings[i],6)});
      }
      if (siblings.length > index+7) result.truncated = true;
      child = parent;
    }
  } catch { result.readError = true; }
  return result;
}

export function restoreComposer(target) {
  // Values pinned by both host Composer sources and their OpenTUI typechecks.
  // Use only in an isolated experiment, not alongside other layout modifiers.
  let ok = true;
  const changes = [[target.inner,"paddingTop",1],[target.inner,"paddingBottom",1],[target.stack,"gap",1]];
  if (target.list) changes.push([target.list,"maxHeight",5]);
  for (const [node, property, value] of changes) {
    try {
      if (node.isDestroyed !== true) node[property] = value;
    } catch {
      ok = false;
    }
  }
  return ok;
}

// Modes select only the spacing of the already identified native Composer.
// Native deliberately leaves every layout property untouched.
const profiles = Object.freeze({
  dense: Object.freeze({padding:0,gap:0}),
  compact: Object.freeze({padding:0,gap:1}),
  comfortable: Object.freeze({padding:1,gap:1}),
});

export function resolveMode(options = {}) {
  if (Object.hasOwn(options,"mode")) {
    return typeof options.mode === "string" &&
      (options.mode === "native" || Object.hasOwn(profiles,options.mode))
      ? options.mode : "native";
  }
  if (Object.hasOwn(options,"compact")) {
    return options.compact === true ? "compact" : "native";
  }
  return "compact";
}

export function showProbeState(options = {}) {
  return options.diagnostics === true || options.debug === true;
}

export function shrinkComposer(target, mode = "compact") {
  if (typeof mode !== "string" || !Object.hasOwn(profiles,mode)) {
    return {ok:true, restored:false};
  }
  const profile = profiles[mode];
  try {
    target.inner.paddingTop = profile.padding;
    target.inner.paddingBottom = profile.padding;
    target.stack.gap = profile.gap;
    if (target.list) target.list.maxHeight = target.listHeight;
    return {ok:true, restored:false};
  } catch {
    return {ok:false, restored:restoreComposer(target)};
  }
}
