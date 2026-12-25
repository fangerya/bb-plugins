// The rows Declutter adds to a message's "…" menu, one for each button you
// switched off in its bar.
//
// bb takes message actions only as registered up front, so there is a fixed
// pool of them, and each switched-off button in the open bar gets one. A row
// stands in for bb's button, which is still in the bar, hidden: it borrows its
// icon and state, and choosing it clicks it. Copy message copies for itself.
import { useSyncExternalStore } from "react";
import {
  experimental_copyToClipboard,
  experimental_PluginIcon as PluginIcon,
  type ExperimentalMessageAction,
  type PluginAppBuilder,
} from "@get-bb/plugin-sdk/app";
import type { ThreadChatMessageReference } from "@get-bb/plugin-sdk";
import { toast } from "sonner";
import { iconOf, messageButtons, type Item } from "../lib/items";

/** More than any message has buttons; one past the last row is only hidden. */
const MENU_SLOTS = 16;
/** bb's menu has its own; a plugin such as Inline Comments adds one to the bar. */
const IN_BB_MENU = "Add to chat";
// bb's compact layout, where its menu already lists every button in the bar.
const COMPACT = "(max-width: 767px)";
/** Longer than bb's menu takes to fade, so its rows stay put meanwhile. */
const CLOSE_MS = 300;

/** A switched-off button, with the plugin whose icon it has if that has no name. */
interface Row {
  item: Item;
  button: HTMLButtonElement;
  iconName: string | null;
  owner: string | null;
  disabled: boolean;
}

/** The message whose menu is open, and its rows. */
interface OpenMenu {
  messageId: string | null;
  rows: readonly Row[];
}

const CLOSED: OpenMenu = { messageId: null, rows: [] };

// One store for every timeline, so none of them looks for itself.
let snapshot = CLOSED;
/**
 * Every row since the menu opened, by label. One whose button goes stays,
 * disabled, or the next would move under the pointer or take the focus.
 */
let opened = new Map<string, Row>();
/** The bar those rows are for. */
let openedIn: Element | null = null;
/** The click that chose a row, which bb does not pass on. */
let chosenBy: MouseEvent | undefined;
const listeners = new Set<() => void>();

function publish(next: OpenMenu): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const useMenu = () => useSyncExternalStore(subscribe, () => snapshot);

function read(bar: Element, off: ReadonlyMap<string | null, Item>): OpenMenu {
  for (const [label, row] of opened) opened.set(label, { ...row, disabled: true });
  for (const [label, button] of messageButtons(bar)) {
    const item = off.get(label);
    if (!item || label === IN_BB_MENU) continue;
    const { name, pluginId } = iconOf(button, item);
    opened.set(label, { item, button, iconName: name, owner: pluginId, disabled: button.disabled });
  }
  return {
    messageId: bar.closest("[data-timeline-row-id]")?.getAttribute("data-timeline-row-id") ?? null,
    rows: window.matchMedia?.(COMPACT).matches ? [] : [...opened.values()],
  };
}

/**
 * Publishes the switched-off `items` that are in the bar whose menu is open,
 * and again as that bar changes: bb keeps a message's rows until their data
 * changes.
 * Returns what stops it.
 */
export function watchMenu(items: readonly Item[]): () => void {
  const off = new Map(items.map((item) => [item.label, item]));
  let open: Element | null = null;
  let closing = 0;
  const update = () => {
    if (open) publish(read(open, off));
  };
  const inBar = new MutationObserver(update);
  const attach = (bar: Element) => {
    window.clearTimeout(closing);
    inBar.disconnect();
    inBar.observe(bar, { attributeFilter: ["aria-label", "disabled"], childList: true, subtree: true });
    // A message being sent gets its final id in place.
    const row = bar.closest("[data-timeline-row-id]");
    if (row) inBar.observe(row, { attributeFilter: ["data-timeline-row-id"] });
    open = bar;
    if (bar !== openedIn) opened = new Map();
    openedIn = bar;
    update();
  };
  // Another window can switch a button while a menu is open.
  const current = document.querySelector("[data-menu-open]");
  if (current) attach(current);
  // bb marks the bar whose menu is open.
  const menus = new MutationObserver((records) => {
    for (const record of records) {
      const bar = record.target as Element;
      if (bar.hasAttribute("data-menu-open")) {
        openedIn = null;
        attach(bar);
      } else if (bar === open) {
        inBar.disconnect();
        open = null;
        closing = window.setTimeout(() => publish(CLOSED), CLOSE_MS);
      }
    }
  });
  menus.observe(document.body, { attributeFilter: ["data-menu-open"], subtree: true });
  const onClick = (event: MouseEvent) => {
    chosenBy = event;
  };
  window.addEventListener("click", onClick, true);
  // Crossing into the compact layout need not change the bar.
  const compact = window.matchMedia?.(COMPACT);
  compact?.addEventListener?.("change", update);
  return () => {
    menus.disconnect();
    inBar.disconnect();
    window.removeEventListener("click", onClick, true);
    compact?.removeEventListener?.("change", update);
    window.clearTimeout(closing);
    publish(CLOSED);
  };
}

// bb's button confirms on itself, which is hidden, ignores a repeat for two
// seconds and shows no toast. So this copies as bb's Copy does from a menu.
async function copyMessage(message: ThreadChatMessageReference): Promise<void> {
  const text = message.role === "user" ? message.text.trim() : message.text;
  const imageUrl = message.experimental_imageUrls[0];
  if (await experimental_copyToClipboard(imageUrl === undefined ? { text } : { text, imageUrl })) {
    toast.success("Copied");
  } else if (imageUrl !== undefined && text && (await experimental_copyToClipboard({ text }))) {
    toast.success("Copied text; image could not be copied");
  } else {
    toast.error("Failed to copy");
  }
}

/** Clicks as the row was clicked: some buttons open a split on Cmd or Ctrl. */
function click(button: HTMLButtonElement): void {
  button.dispatchEvent(new MouseEvent("click", chosenBy ?? { bubbles: true, cancelable: true }));
}

export function registerMenu(app: PluginAppBuilder): void {
  for (let slot = 0; slot < MENU_SLOTS; slot++) {
    // bb draws a row without a named icon with this plugin's.
    const ownersIcon = `declutter/menu-${slot}`;
    app.experimental_icons.register({
      name: ownersIcon,
      component: function OwnersIcon({ className }) {
        const owner = useMenu().rows[slot]?.owner;
        return owner ? <PluginIcon pluginId={owner} icon={null} className={className} /> : null;
      },
    });
    app.slots.messageAction({
      id: `menu-${slot}`,
      title: "Declutter menu row",
      experimental_placement: "menu",
      experimental_useData: useMenu,
      experimental_item: ({ message, data }) => {
        const row = data.messageId === message.id ? data.rows[slot] : undefined;
        if (!row) return null;
        const label = row.item.label ?? "";
        return {
          label,
          icon: (row.iconName ?? ownersIcon) as ExperimentalMessageAction["icon"],
          disabled: row.disabled,
          run: label === "Copy message" ? () => copyMessage(message) : () => click(row.button),
        };
      },
    });
  }
}
