function cleanText(value) {
  return typeof value === "string" ? value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 160) : "";
}

export function modelLabel(messages, models, status) {
  const msg = messages.findLast(item => item.type === "assistant");
  const provider = cleanText(msg?.model?.providerID);
  const id = cleanText(msg?.model?.id);
  if (!provider || !id) return "Model: pending";
  const model = models?.find(item => item.providerID === msg.model.providerID && item.id === msg.model.id);
  const name = cleanText(model?.name);
  const active = status === "running" && msg.time?.completed === undefined;
  const label = name ? `${name} (${provider})` : `${provider}/${id}`;
  return `${active ? "Model" : "Last model"}: ${label}`;
}

function headerLabels(node, isBox, isText, depth = 0) {
  if (depth > 3) return [];
  if (isText(node)) return [node.chunks.map(chunk => chunk.text).join("").trim()];
  if (!isBox(node)) return [];
  return node.getChildren().flatMap(child => headerLabels(child, isBox, isText, depth + 1));
}

export function findComposer(anchor, isBox, isText) {
  const parent = anchor?.parent;
  if (!parent || typeof parent.getChildren !== "function") return;
  const siblings = parent.getChildren();
  const index = siblings.indexOf(anchor);
  if (index < 0) return;
  // Only the immediate next sibling of our session.composer.top marker.
  const outer = siblings[index + 1];
  if (!isBox(outer) || outer.visible !== true) return;
  const outerChildren = outer.getChildren();
  if (outerChildren.length !== 1 || !isBox(outerChildren[0])) return;
  const inner = outerChildren[0];
  const innerChildren = inner.getChildren();
  if (innerChildren.length !== 1 || !isBox(innerChildren[0])) return;
  const stack = innerChildren[0];
  const children = stack.getChildren();
  if (children.length < 2 || !isBox(children[0])) return;
  const labels = headerLabels(children[0], isBox, isText);
  const fingerprint = labels.join("|");
  if (fingerprint !== "Subagents|Shell|esc" && fingerprint !== "Subagents|Shell|Terminals|esc") return;
  return {outer, inner, stack};
}

export function restoreComposer(target) {
  // Pinned v2.3.2 defaults; these OpenTUI 0.9.12 setters have no public getters.
  // Use only in an isolated experiment, not alongside other layout modifiers.
  let ok = true;
  for (const [node, property, value] of [[target.inner,"paddingTop",1],[target.inner,"paddingBottom",1],[target.stack,"gap",1]]) {
    try {
      if (node.isDestroyed !== true) node[property] = value;
    } catch {
      ok = false;
    }
  }
  return ok;
}

export function shrinkComposer(target) {
  try {
    target.inner.paddingTop = 0;
    target.inner.paddingBottom = 0;
    target.stack.gap = 0;
    return {ok:true, restored:false};
  } catch {
    return {ok:false, restored:restoreComposer(target)};
  }
}
