// What Declutter can hide, how it finds each thing in bb's DOM, and the CSS
// that hides it.
//
//   header   a plugin's control: [data-bb-plugin=P] > [role=group][aria-label=L]
//            bb's own button:    button[aria-label=L] outside any plugin root
//            bb's split button:  [data-thread-header-responsive-action], named by
//                                its first button. Commit has no aria-label, only
//                                text, which CSS cannot match, so the overlay
//                                marks those (markTextNamed) and CSS hides the mark.
//   banner   [data-app-composer] > div > [data-bb-plugin=P]. One per plugin;
//            bb does not mark which of a plugin's banners is which.
//   composer bb groups actions by plugin and marks each group inline or overflow.
//   message  [data-message-column] div > button[aria-label=L]
//            :has(~ button[aria-label="Message actions"]). bb puts no hook on
//            the bar that holds a message's actions, so an action is found by
//            the one button every bar ends with, its menu. bb draws these
//            itself, plugin actions included, so only the label tells them
//            apart.
//   selection [role=group][aria-label="Selection actions"] > div > button. The
//            buttons have text and no aria-label, so the overlay marks them
//            (markTextNamed), as it does Commit.
//
// A :has() goes on the element being hidden, never on an ancestor of it. In
// Chrome, `div:has(…) > button` makes every div a :has() anchor, and then any
// change inside one (a keystroke in a question card's text box, say) restyles
// the whole thread: 35ms a keystroke from this one rule, on a thread with
// sixty plugins' stylesheets.

export const SURFACES = ["header", "banner", "composer", "message", "selection"] as const;
export type Surface = (typeof SURFACES)[number];

export interface Item {
  surface: Surface;
  /** The plugin that draws it, or null for bb's own (and for every message action and selection button). */
  pluginId: string | null;
  /** Its accessible name, shortcut hint removed. Null for banners and composer action groups. */
  label: string | null;
  /** The icon it had when first seen, which is not part of its identity. */
  icon?: ItemIcon;
}

export interface ItemIcon {
  /** What bb calls it, or null when the control has no named one. */
  name: string | null;
  /** The plugin whose own icon does for it when there is no name, or none that bb knows. */
  pluginId: string | null;
}

export const LABEL_MAX = 300;
export const PLUGIN_ID_MAX = 200;
export const ICON_MAX = 200;

/** Whether it was recorded before items had an icon and a place, and so is due to be reported again. */
export function isDated(item: Item): boolean {
  return item.icon === undefined;
}

/** One string per item, lossless, so the hidden list can be turned back into CSS. */
export function keyOf(item: Item): string {
  return JSON.stringify([item.surface, item.pluginId, item.label]);
}

export function itemOf(key: string): Item | null {
  try {
    const parsed: unknown = JSON.parse(key);
    if (!Array.isArray(parsed) || parsed.length !== 3) return null;
    const [surface, pluginId, label] = parsed as unknown[];
    if (!SURFACES.includes(surface as Surface)) return null;
    if (pluginId !== null && typeof pluginId !== "string") return null;
    if (label !== null && typeof label !== "string") return null;
    return { surface: surface as Surface, pluginId, label };
  } catch {
    return null;
  }
}

/**
 * bb appends the keyboard shortcut to some names: "Show right panel (⌘ J)",
 * "Open workspace in VS Code (⌘ O)". Dropped, so the item is the same on
 * every platform; `labelSelector` matches either form.
 */
export function cleanLabel(label: string): string {
  return label.replace(/\s+\([^()]*(?:[⌘⌥⇧⌃]|\bCtrl\b|\bAlt\b|\bShift\b)[^()]*\)$/u, "").trim();
}

const HEADER_ROW = '[data-testid="app-page-header-content-row"]';
const HEADER_CONTROLS =
  '[data-thread-header-workflow-actions] > [data-bb-plugin] > [role="group"][aria-label]';
const RESPONSIVE = "[data-thread-header-responsive-action]";
const BANNERS = "[data-app-composer] > div > [data-bb-plugin]";
const PROMPTBOX = "[data-promptbox]";
const INLINE_COMPOSER_GROUP = '[data-plugin-composer-action-placement="inline"]';
const COMPOSER_PLUGIN = "data-plugin-composer-action-plugin";
// Not an attribute on the bar: the only one it has ever carried came from the
// Chat Timestamps plugin, and went when that plugin was switched off.
export const MESSAGE_MENU = "Message actions";
const MESSAGE_ACTION = "[data-message-column] div > button";
const SELECTION_BAR = '[role="group"][aria-label="Selection actions"]';

/** Set by the overlay on what it hides but CSS cannot name: see markTextNamed. */
export const MARK_ATTR = "data-declutter-hidden";

/** A CSS string literal. */
function str(value: string): string {
  return `"${value.replace(/["\\]/g, "\\$&").replace(/\n/g, "\\a ")}"`;
}

/** Matches the clean label with or without bb's shortcut hint after it. */
function labelSelectors(prefix: string, label: string): string[] {
  return [`${prefix}[aria-label=${str(label)}]`, `${prefix}[aria-label^=${str(`${label} (`)}]`];
}

export function selectorsFor(item: Item): string[] {
  switch (item.surface) {
    case "header":
      if (item.label === null) return [];
      if (item.pluginId !== null) {
        return [
          `[data-thread-header-workflow-actions] > [data-bb-plugin=${str(item.pluginId)}] > [role="group"][aria-label=${str(item.label)}]`,
        ];
      }
      return [
        // A split button (Open in VS Code and its app chooser) is hidden whole.
        `${HEADER_ROW} ${RESPONSIVE}:has(${labelSelectors("button", item.label).join(", ")})`,
        ...labelSelectors("button", item.label).map(
          (button) => `${HEADER_ROW} ${button}:not([data-bb-plugin-root] *)`,
        ),
        `${HEADER_ROW} ${RESPONSIVE}[${MARK_ATTR}]`,
      ];
    case "banner":
      return item.pluginId === null
        ? []
        : [`[data-app-composer] > div > [data-bb-plugin=${str(item.pluginId)}]`];
    case "composer":
      return item.pluginId === null
        ? []
        : [`${PROMPTBOX} ${INLINE_COMPOSER_GROUP}[${COMPOSER_PLUGIN}=${str(item.pluginId)}]`];
    case "message":
      if (item.label === null) return [];
      // The menu is the bar's last button, so it has no menu after it.
      if (item.label === MESSAGE_MENU) return labelSelectors(MESSAGE_ACTION, item.label);
      return labelSelectors(MESSAGE_ACTION, item.label).map(
        (button) => `${button}:has(~ button[aria-label="${MESSAGE_MENU}"])`,
      );
    case "selection":
      // The bar itself when nothing in it is left, or one of its parts.
      return item.label === null ? [] : [`${SELECTION_BAR}[${MARK_ATTR}]`, `${SELECTION_BAR} [${MARK_ATTR}]`];
  }
}

/** The stylesheet that hides `items`. Empty when nothing is hidden. */
export function stylesheetFor(items: readonly Item[]): string {
  const selectors = [...new Set(items.flatMap(selectorsFor))];
  if (selectors.length === 0) return "";
  return `${selectors.join(",\n")} {\n  display: none !important;\n}\n`;
}

function attr(el: Element, name: string): string | null {
  const value = el.getAttribute(name)?.trim();
  return value ? value : null;
}

/** bb's split buttons under `root`, each named by its first button's label or text. */
function splitButtons(root: ParentNode): { el: Element; label: string }[] {
  const found: { el: Element; label: string }[] = [];
  for (const el of root.querySelectorAll(RESPONSIVE)) {
    if (el.closest("[data-bb-plugin-root]")) continue;
    const button = el.querySelector("button");
    const name = button && (attr(button, "aria-label") ?? button.textContent?.trim());
    if (name) found.push({ el, label: cleanLabel(name) });
  }
  return found;
}

/** The selection bar's buttons under `root`, each with the wrapper that also holds its divider. */
function selectionButtons(bar: Element): { el: Element; label: string }[] {
  const found: { el: Element; label: string }[] = [];
  for (const el of bar.querySelectorAll(":scope > div")) {
    const name = el.querySelector(":scope > button")?.textContent?.trim();
    if (name) found.push({ el, label: cleanLabel(name).slice(0, LABEL_MAX) });
  }
  return found;
}

/** The icon on the first button of `item`, which `el` draws. */
export function iconOf(el: Element, { surface, pluginId }: Item): ItemIcon {
  if (surface === "banner") return { name: null, pluginId };
  const button = el.matches("button") ? el : el.querySelector("button");
  const icon = button?.querySelector("[data-icon], [data-plugin-icon-asset]");
  const name = icon ? attr(icon, "data-icon") : null;
  if (name && name.length <= ICON_MAX) return { name, pluginId };
  // bb's Open folder in … shows the app's picture.
  if (el.matches(RESPONSIVE)) return { name: "FolderOpen", pluginId };
  // An action registered without an icon shows its plugin's.
  const owner = icon?.getAttribute("data-plugin-icon-asset")?.match(/\/plugins\/([^/]+)\/assets\/icon\b/)?.[1];
  return { name: null, pluginId: pluginId ?? owner?.slice(0, PLUGIN_ID_MAX) ?? null };
}

/**
 * Puts the keys of `seen`, one bar's from first to last, that `order` lacks
 * into it, each after the key it follows on the bar. No one bar has every
 * button: bb gives a reply and a question different ones.
 */
export function placeInOrder(order: string[], seen: readonly string[]): void {
  seen.forEach((key, index) => {
    if (order.includes(key)) return;
    const next = order.findIndex((other) => seen.includes(other));
    const at = index > 0 ? order.indexOf(seen[index - 1]!) + 1 : next < 0 ? order.length : next;
    order.splice(at, 0, key);
  });
}

/** Whether something other than our mark hides `el`, as another plugin may. */
function hiddenByAnother(el: Element): boolean {
  return !el.hasAttribute(MARK_ATTR) && getComputedStyle(el).display === "none";
}

/**
 * Marks what `items` hides that only its text names, and unmarks the rest: bb's
 * split buttons, and the selection bar's buttons. Returns whether any of
 * `items` could need a mark, so the caller knows to keep re-running it as bb
 * re-renders.
 */
export function markTextNamed(root: ParentNode, items: readonly Item[]): boolean {
  const namesOn = (surface: Surface) =>
    new Set(
      items.flatMap((item) => (item.surface === surface && item.pluginId === null && item.label ? [item.label] : [])),
    );
  const header = namesOn("header");
  const selection = namesOn("selection");
  const want = new Set<Element>();
  if (header.size > 0) {
    for (const row of root.querySelectorAll(HEADER_ROW)) {
      for (const split of splitButtons(row)) if (header.has(split.label)) want.add(split.el);
    }
  }
  if (selection.size > 0) {
    for (const bar of root.querySelectorAll(SELECTION_BAR)) {
      const buttons = selectionButtons(bar);
      if (!buttons.some((button) => selection.has(button.label))) continue;
      const shown = buttons.filter((button) => !selection.has(button.label) && !hiddenByAnother(button.el));
      if (shown.length === 0) {
        want.add(bar);
        continue;
      }
      for (const button of buttons) if (selection.has(button.label)) want.add(button.el);
      // bb puts a divider before every button but the first it drew.
      const divider = shown[0]!.el.querySelector(":scope > span[aria-hidden]");
      if (divider) want.add(divider);
    }
  }
  for (const el of root.querySelectorAll(`[${MARK_ATTR}]`)) if (!want.has(el)) el.removeAttribute(MARK_ATTR);
  for (const el of want) if (!el.hasAttribute(MARK_ATTR)) el.setAttribute(MARK_ATTR, "");
  return header.size > 0 || selection.size > 0;
}

/** The message bar's buttons in `root`, hidden or not, by catalog name and without the menu's own. */
export function messageButtons(root: Element): Map<string, HTMLButtonElement> {
  const found = new Map<string, HTMLButtonElement>();
  const menu = root.querySelector(`button[aria-label="${MESSAGE_MENU}"]`);
  for (const button of menu?.parentElement?.querySelectorAll<HTMLButtonElement>(":scope > button[aria-label]") ?? []) {
    if (button !== menu) found.set(cleanLabel(attr(button, "aria-label") ?? "").slice(0, LABEL_MAX), button);
  }
  return found;
}

/**
 * Every item on screen now, each kind in the order it is
 * drawn. Hidden ones are included: hiding is `display: none`, so a hidden item
 * is still in the DOM and still found.
 */
export function scan(root: ParentNode): Item[] {
  const found = new Map<string, Item>();
  const bars: string[][] = [];
  const startBar = () => bars[bars.push([]) - 1]!;
  /** Adds `item`, drawn by `el`, to the bar `drawn`. */
  const add = (drawn: string[], el: Element, item: Item) => {
    if (item.label !== null) item.label = item.label.slice(0, LABEL_MAX);
    if (item.pluginId !== null && item.pluginId.length > PLUGIN_ID_MAX) return;
    const key = keyOf(item);
    drawn.push(key);
    if (!found.has(key)) found.set(key, { ...item, icon: iconOf(el, item) });
  };

  for (const row of root.querySelectorAll(HEADER_ROW)) {
    const drawn = startBar();
    const splits = new Map(splitButtons(row).map((split) => [split.el, split.label]));
    for (const el of row.querySelectorAll(`${HEADER_CONTROLS}, ${RESPONSIVE}, button[aria-label]`)) {
      const label = splits.get(el) ?? attr(el, "aria-label");
      if (!label) continue;
      if (el.matches(HEADER_CONTROLS)) {
        const pluginId = attr(el.parentElement!, "data-bb-plugin");
        if (pluginId) add(drawn, el, { surface: "header", pluginId, label });
      } else if (splits.has(el) || !el.closest(`[data-bb-plugin-root], ${RESPONSIVE}`)) {
        add(drawn, el, { surface: "header", pluginId: null, label: cleanLabel(label) });
      }
    }
  }

  for (const composer of root.querySelectorAll("[data-app-composer]")) {
    const drawn = startBar();
    for (const banner of composer.querySelectorAll(BANNERS)) {
      const pluginId = attr(banner, "data-bb-plugin");
      if (pluginId) add(drawn, banner, { surface: "banner", pluginId, label: null });
    }
  }

  for (const promptbox of root.querySelectorAll(PROMPTBOX)) {
    const drawn = startBar();
    for (const group of promptbox.querySelectorAll(`${INLINE_COMPOSER_GROUP}[${COMPOSER_PLUGIN}]`)) {
      const pluginId = attr(group, COMPOSER_PLUGIN);
      const button = group.querySelector(":scope > [data-plugin-composer-action] button");
      if (pluginId && button) add(drawn, button, { surface: "composer", pluginId, label: null });
    }
  }

  // Found by its menu: a :has() for the bar costs more on a long thread.
  for (const menu of root.querySelectorAll(`${MESSAGE_ACTION}[aria-label="${MESSAGE_MENU}"]`)) {
    const drawn = startBar();
    for (const button of menu.parentElement!.querySelectorAll(":scope > button[aria-label]")) {
      const label = attr(button, "aria-label");
      if (label) add(drawn, button, { surface: "message", pluginId: null, label: cleanLabel(label) });
    }
  }

  for (const bar of root.querySelectorAll(SELECTION_BAR)) {
    const drawn = startBar();
    for (const { el, label } of selectionButtons(bar)) {
      // Inline Comments hides bb's Add to chat and draws its own further on.
      if (!hiddenByAnother(el)) add(drawn, el, { surface: "selection", pluginId: null, label });
    }
  }

  // The bar with the most buttons says the most about their order.
  const order: string[] = [];
  for (const drawn of bars.sort((a, b) => b.length - a.length)) placeInOrder(order, drawn);
  return order.map((key) => found.get(key)!);
}
