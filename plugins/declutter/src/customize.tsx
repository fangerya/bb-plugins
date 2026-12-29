// The list of switches, one per item any window has seen. The same component
// is the plugin's settings section and the thread panel tab; in the panel the
// thread stays in view, so a switch shows its effect as you flip it.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  experimental_Icon as Icon,
  experimental_PluginIcon as PluginIcon,
  useRealtime,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { isDated, MESSAGE_MENU, type Item, type ItemIcon, type Surface } from "../lib/items";
import { CHANGED } from "../lib/state";
import type { rpcContract } from "../server";

interface Entry {
  key: string;
  item: Item;
}

const GROUPS: { surface: Surface; title: string; where: string; empty: string }[] = [
  {
    surface: "header",
    title: "At the top of a thread",
    where: "The buttons in the row with the thread's title.",
    empty: "Nothing yet. Open a thread and its header controls appear here.",
  },
  {
    surface: "banner",
    title: "Above the prompt box",
    where: "The banners plugins show just above where you type. One switch per plugin.",
    empty: "Nothing yet. Open a thread and the plugins that add banners appear here.",
  },
  {
    surface: "composer",
    title: "Inside the prompt box",
    where: "Each switch controls one plugin's buttons beside the microphone in every prompt box. The More plugin actions menu stays the same.",
    empty: "Nothing yet. Open New Thread to find plugins that add buttons there.",
  },
  {
    surface: "message",
    title: "Under each message",
    where: "The bar of icons below a message. Switch one off to move it to the message's … menu.",
    empty: "Nothing yet. Open a thread with messages and their actions appear here.",
  },
  {
    surface: "selection",
    title: "On selected text",
    where: "The bar that pops up when you select text in a message, file, diff or terminal.",
    empty: "Nothing yet. Select some text in a message and the bar's buttons appear here.",
  },
];

/**
 * Plugin display names, best effort. The SDK has no way to list plugins, so
 * this reads the endpoint bb's own Plugins screen uses; when that fails the
 * list shows plugin ids instead.
 */
function usePluginNames(): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let live = true;
    fetch("/api/v1/plugins", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => {
        const plugins = (body as { plugins?: unknown } | null)?.plugins;
        if (!live || !Array.isArray(plugins)) return;
        const next = new Map<string, string>();
        for (const plugin of plugins as { id?: unknown; name?: unknown }[]) {
          if (typeof plugin.id === "string" && typeof plugin.name === "string") {
            next.set(plugin.id, plugin.name);
          }
        }
        setNames(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return names;
}

export function describeItem(item: Item, names: ReadonlyMap<string, string>): { name: string; source: string } {
  const plugin = item.pluginId === null ? null : (names.get(item.pluginId) ?? item.pluginId);
  if (item.surface === "banner") return { name: plugin ?? "Banner", source: "" };
  if (item.surface === "composer") return { name: plugin ?? "Composer actions", source: "" };
  if (item.surface === "message" && item.label === MESSAGE_MENU) {
    return { name: item.label, source: "The … button. Hiding it hides its menu too." };
  }
  if (item.surface === "message" || item.surface === "selection") return { name: item.label ?? "", source: "" };
  return { name: item.label ?? "", source: plugin ?? "bb" };
}

/**
 * Registered in app.tsx as an icon that draws `IconOwner`'s own. A plugin can
 * bundle icons under names bb does not have, and bb tells only by drawing the
 * fallback, which it takes by name.
 */
export const PLUGIN_ICON = "declutter/plugin";
const IconOwner = createContext("");
export function OwnersIcon({ className }: { className?: string }) {
  return <PluginIcon pluginId={useContext(IconOwner)} icon={null} className={className} />;
}

/** The icon the control has on screen, or else its plugin's. */
function RowIcon({ icon }: { icon: ItemIcon | undefined }) {
  const className = "size-4 shrink-0 text-muted-foreground";
  if (!icon?.name) {
    return icon?.pluginId ? (
      <PluginIcon pluginId={icon.pluginId} icon={null} className={className} />
    ) : (
      <span className={className} />
    );
  }
  if (icon.pluginId === null) return <Icon name={icon.name} className={className} aria-hidden />;
  return (
    <IconOwner.Provider value={icon.pluginId}>
      <Icon name={icon.name} fallback={PLUGIN_ICON} className={className} aria-hidden />
    </IconOwner.Provider>
  );
}

function Toggle({ shown, label, onChange }: { shown: boolean; label: string; onChange: (shown: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      aria-label={`Show ${label}`}
      onClick={() => onChange(!shown)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        shown ? "bg-primary" : "bg-muted-foreground/30"
      }`}
    >
      <span
        className={`inline-block size-4 rounded-full bg-background shadow transition-transform ${
          shown ? "translate-x-[18px]" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function Customize() {
  const rpc = useRpc<typeof rpcContract>();
  const names = usePluginNames();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const state = await rpc.call("state_get");
      setEntries(state.items.map(({ key, item }) => ({ key, item })));
      setHidden(new Set(state.hidden));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [rpc]);

  useEffect(() => void load(), [load]);
  useRealtime(CHANGED, () => void load());

  const toggle = (key: string, shown: boolean) => {
    setHidden((current) => {
      const next = new Set(current);
      if (shown) next.delete(key);
      else next.add(key);
      return next;
    });
    rpc.call("hidden_set", { key, hidden: !shown }).then(
      (result) => setHidden(new Set(result.hidden)),
      (cause: unknown) => {
        setError(cause instanceof Error ? cause.message : String(cause));
        void load();
      },
    );
  };

  const showAll = () => {
    rpc.call("hidden_reset").then(
      () => setHidden(new Set()),
      (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)),
    );
  };

  const groups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        rows: (entries ?? [])
          .filter((entry) => entry.item.surface === group.surface)
          // Those with no place yet go last.
          .sort((a, b) => Number(isDated(a.item)) - Number(isDated(b.item)))
          .map((entry) => ({ ...entry, ...describeItem(entry.item, names) })),
      })),
    [entries, names],
  );

  if (entries === null) {
    return <p className="text-sm text-muted-foreground">{error ?? "Loading…"}</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {groups.map((group) => (
        <section key={group.surface} aria-label={group.title} className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">{group.title}</h3>
          <p className="mb-1 text-sm text-muted-foreground">{group.where}</p>
          {group.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{group.empty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {group.rows.map((row) => (
                <li key={row.key} className="flex items-center gap-3 px-3 py-2">
                  <RowIcon icon={row.item.icon} />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm ${hidden.has(row.key) ? "text-muted-foreground" : ""}`}>
                      {row.name}
                    </div>
                    {row.source ? <div className="text-xs text-muted-foreground">{row.source}</div> : null}
                  </div>
                  <Toggle shown={!hidden.has(row.key)} label={row.name} onChange={(shown) => toggle(row.key, shown)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {hidden.size > 0 ? (
        <div>
          <button
            type="button"
            onClick={showAll}
            className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
          >
            Show everything
          </button>
        </div>
      ) : null}
    </div>
  );
}
