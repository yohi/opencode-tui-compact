import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Plugin } from "@opencode/plugin/tui";
import { BoxRenderable, TextRenderable, ScrollBoxRenderable } from "@opentui/core";
import { createMemo, createSignal, onMount, onCleanup, Show } from "solid-js";
import { isSupportedHostVersion, modelStatusParts, findComposer, shrinkComposer, restoreComposer, diagnoseComposer, sameComposer, resolveMode, showProbeState, showSessionMetrics, executionLabel, observedModelMetrics, sessionMetricParts, toneColor, displayOptions, statusLayout, observeRenderRows, planComposer, sameComposerPlan } from "./poc.mjs";

type Context = Plugin.Context;
const isBox = (node: unknown) => node instanceof BoxRenderable;
const isText = (node: unknown) => node instanceof TextRenderable;
const isScroll = (node: unknown) => node instanceof ScrollBoxRenderable;

function ChildProbe(props: { context: Context; sessionID: string }) {
  const ctx = props.context;
  const mode = resolveMode(ctx.options);
  const [state, setState] = createSignal("off");
  const display = displayOptions(ctx.options);
  const label = createMemo(() => {
    const session = ctx.data.session.get(props.sessionID);
    return modelStatusParts(
      ctx.data.session.message.list(props.sessionID),
      ctx.data.location.model.list(session?.location ?? ctx.location),
      ctx.data.session.status(props.sessionID),
      session?.agent,
      ctx.options,
    );
  });

  const metricsEnabled = showSessionMetrics(ctx.options);
  const adaptive = ctx.options.adaptive === true && ctx.options.diagnostics !== true;
  const [rows, setRows] = createSignal<number | undefined>(adaptive ? ctx.renderer.height : undefined);
  const layout = createMemo(() => statusLayout(ctx.options, rows()));
  const [now, setNow] = createSignal(Date.now());
  // Separate history-derived metrics from the wall clock; no history scan every second.
  const observed = createMemo(() => {
    if (!metricsEnabled || (!display.context && !display.variant)) return {};
    const session = ctx.data.session.get(props.sessionID);
    if (!session?.parentID) return {};
    return observedModelMetrics(
      ctx.data.session.message.list(props.sessionID),
      ctx.data.location.model.list(session.location),
      session.revert?.messageID,
    );
  });
  const execution = createMemo(() => {
    if (!metricsEnabled || !display.elapsed) return undefined;
    const session = ctx.data.session.get(props.sessionID);
    if (!session?.parentID) return undefined;
    return executionLabel(session.time, ctx.data.session.status(props.sessionID), now());
  });

  const metricsParts = createMemo(() => sessionMetricParts(execution(), observed(), ctx.options));
  const color = (tone: string) => toneColor(ctx.theme, tone);

  let anchor: BoxRenderable | undefined;
  let applied: ReturnType<typeof planComposer> | undefined;
  let disabled = false;
  const warn = () => ctx.ui.toast.show({
    title: "TUI compact PoC", message: "Composer restoration failed; restart this TUI.",
    variant: "warning",
  });
  function restore() {
    if (!applied) return true;
    const old = applied.target;
    applied = undefined;
    const ok = restoreComposer(old);
    if (!ok) warn();
    return ok;
  }
  function tick() {
    if (disabled) return;
    try {
      const route = ctx.ui.router.current();
      const session = ctx.data.session.get(props.sessionID);
      const active = route.type === "session" && route.sessionID === props.sessionID && !!session?.parentID;
      const next = active ? findComposer(anchor, isBox, isText, isScroll, ctx.app.version) : undefined;
      if (applied && !sameComposer(applied.target, next)) {
        if (!restore()) {
          disabled = true;
          setState("restore failed");
          return;
        }
      }
      if (!next) {
        setState("no match");
        return;
      }
      // Reuse the existing bounded 250ms tick. No additional resize listener
      // or native scrolling/selection changes are necessary.
      const plan = planComposer(next, mode, ctx.options,
        ctx.options.adaptiveComposer === true ? ctx.renderer.height : undefined);
      if (sameComposerPlan(applied, plan)) return;
      const result = shrinkComposer(plan.target, plan.mode);
      if (!result.ok) {
        // shrinkComposer has already attempted to restore this target.
        applied = undefined;
        disabled = true;
        setState(result.restored ? "failed; restored" : "restore failed");
        if (!result.restored) warn();
        else ctx.ui.toast.show({title:"TUI compact",message:"Layout change failed; native layout restored.",variant:"warning"});
        return;
      }
      applied = plan;
      setState(plan.target.list ? `list ${plan.target.listHeight}/5` : "padding set");
    } catch {
      const ok = restore();
      disabled = true;
      setState(ok ? "error; stopped" : "restore failed");
    }
  }
  onMount(() => {
    if (adaptive) {
      // Resize is emitted after OpenTUI accepts the new render dimensions.
      // The listener is scoped to this child slot and removed on unmount.
      onCleanup(observeRenderRows(ctx.renderer, setRows));
    }
    if (metricsEnabled && display.elapsed) {
      const clock = setInterval(() => setNow(Date.now()), 1000);
      onCleanup(() => clearInterval(clock));
    }
    // Diagnostics takes precedence over layout mutation.
    if (ctx.options.diagnostics === true) {
      setState("diagnostic pending");
      const timer = setTimeout(() => {
        try {
          const route = ctx.ui.router.current();
          const session = ctx.data.session.get(props.sessionID);
          if (route.type !== "session" || route.sessionID !== props.sessionID || !session?.parentID) return;
          const snapshot = diagnoseComposer(anchor, isBox, isText, ctx.app.version);
          const directory = mkdtempSync(join(tmpdir(), "opencode-tui-compact-"));
          const path = join(directory, "composer.json");
          writeFileSync(path, JSON.stringify(snapshot, null, 2) + "\n", {mode:0o600,flag:"wx"});
          setState("diagnostic saved");
          ctx.ui.toast.show({title:"TUI compact diagnostic",message:path,variant:"info"});
        } catch {
          setState("diagnostic failed");
          ctx.ui.toast.show({title:"TUI compact diagnostic",message:"Could not save diagnostic snapshot.",variant:"warning"});
        }
      }, 1500);
      onCleanup(() => clearTimeout(timer));
      return;
    }
    if (mode === "native") return;
    setState("probing");
    // Renderer tree may not yet exist at Solid mount; bounded scan of one sibling.
    const timer = setInterval(tick, 250);
    onCleanup(() => {
      clearInterval(timer);
      restore();
    });
  });

  return (
    <box
      ref={(node: BoxRenderable) => { anchor = node; }}
      flexShrink={0}
      minWidth={0}
      paddingLeft={2}
      paddingRight={2}
      paddingBottom={layout().bottom}
    >
      <text fg={ctx.theme.text.muted} wrapMode="none">
        <span style={{fg: color(label().tone)}}>{label().state}</span>{label().detail}{showProbeState(ctx.options) ? ` · compact: ${state()}` : ""}
      </text>
      <Show when={layout().metrics}>
        <text fg={ctx.theme.text.muted} wrapMode="none">
          <span style={{fg: color(metricsParts()[0]?.tone ?? "muted")}}>{metricsParts()[0]?.text ?? ""}</span>{metricsParts().length > 1 ? " · " : ""}<span style={{fg: color(metricsParts()[1]?.tone ?? "muted")}}>{metricsParts()[1]?.text ?? ""}</span>{metricsParts().length > 2 ? " · " : ""}<span style={{fg: color(metricsParts()[2]?.tone ?? "muted")}}>{metricsParts()[2]?.text ?? ""}</span>
        </text>
      </Show>
    </box>
  );
}

export default Plugin.define({
  id: "yohi.opencode-tui-compact.poc",
  setup(context) {
    // Allow only the observed host and exact compatibility candidate. No app/server config writes.
    if (!isSupportedHostVersion(context.app.version)) return;
    return context.ui.slot({
      append: "session.composer.top",
      render: (props) => (
        <Show when={(() => {
          const route = context.ui.router.current();
          return route.type === "session" && route.sessionID === props.sessionID &&
            !!context.data.session.get(props.sessionID)?.parentID;
        })()} keyed>
          {(_active: boolean) => <ChildProbe context={context} sessionID={props.sessionID} />}
        </Show>
      ),
    });
  },
});
