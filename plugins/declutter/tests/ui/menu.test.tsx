// The rows in a message's "…" menu: which show while it is open, how they
// follow its bar, and what choosing one does.
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { keyOf, type Item } from "../../lib/items";
import { CHANGED } from "../../lib/state";
import { DeclutterOverlay, STYLE_ID } from "../../src/overlay";
import type { rpcContract } from "../../server";
import { mountBb } from "../fixture";

// The SDK's stand-in does not say which plugin's icon it is.
vi.mock("@get-bb/plugin-sdk/app", async (original) => ({
  ...(await original<object>()),
  experimental_PluginIcon: ({ pluginId }: { pluginId: string }) => <i data-plugin={pluginId} />,
}));

const app = await loadPluginApp(() => import("../../app"));
const slots = app.messageActions;

const message = (label: string): Item => ({ surface: "message", pluginId: null, label });
const ANSWER = "thr_a:assistant:1";
const QUESTION = "thr_a:user:2";

let hidden: string[];
/** What the message says now, which a streaming reply changes. */
let text: string;

/** The overlay with `hidden`, and bb's side of the rows: their data, and each evaluated. */
async function open() {
  const view = renderSlot<object, typeof rpcContract>({ component: DeclutterOverlay }, {}, {
    rpc: {
      state_get: () => ({ items: [], hidden }),
      items_report: () => ({ added: 0 }),
      hidden_set: () => ({ hidden }),
      hidden_reset: () => ({ hidden: [] }),
    },
  });
  const data = renderHook(() => slots.map((slot) => slot.experimental_useData!({ threadId: "thr_a" })));
  await waitFor(() => expect(view.rpcCalls.length).toBeGreaterThan(0));
  await act(() => Promise.resolve());
  const rows = (messageId: string) =>
    slots.flatMap((slot, index) => {
      const message = { id: messageId, role: "assistant", text, experimental_imageUrls: [] };
      const row = slot.experimental_item!({ message, data: data.result.current[index] } as never);
      return row ? [row] : [];
    });
  const labels = (messageId: string) => rows(messageId).map((row) => row.label);
  /** Opens a message's menu as bb marks it, and waits for the new rows. */
  const openMenu = async (messageId: string) => {
    const [before] = data.result.current;
    bar(messageId).parentElement!.setAttribute("data-menu-open", "");
    await waitFor(() => expect(data.result.current[0]).not.toBe(before));
  };
  return { view, data, rows, labels, openMenu };
}

const bar = (messageId: string, root: ParentNode = document) =>
  root.querySelector(`[data-timeline-row-id="${messageId}"] [aria-label="Message actions"]`)!.parentElement!;
const button = (messageId: string, label: string, root: ParentNode = document) =>
  bar(messageId, root).querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;

beforeEach(() => {
  hidden = [message("Reply in side chat"), message("Edit message"), message("Mark unread from here")].map(keyOf);
  text = "An answer";
  localStorage.clear();
  document.head.innerHTML = "";
  mountBb();
  vi.unstubAllGlobals();
});

describe("menu rows", () => {
  it("are registered for the menu only", () => {
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((slot) => slot.experimental_placement === "menu")).toBe(true);
  });

  it("show the open message's switched-off buttons in the bar's order, and none for another message", async () => {
    const { labels, openMenu } = await open();
    await openMenu(ANSWER);
    expect(labels(ANSWER)).toEqual(["Mark unread from here", "Reply in side chat"]);
    expect(labels(QUESTION)).toEqual([]);
    await openMenu(QUESTION);
    expect(labels(QUESTION)).toEqual(["Edit message"]);
    expect(labels(ANSWER)).toEqual([]);
  });

  it("list a button that is hidden in the bar", async () => {
    const { labels, openMenu } = await open();
    await waitFor(() => expect(document.getElementById(STYLE_ID)).not.toBeNull());
    await openMenu(ANSWER);
    expect(getComputedStyle(button(ANSWER, "Mark unread from here")).display).toBe("none");
    expect(labels(ANSWER)).toEqual(["Mark unread from here", "Reply in side chat"]);
  });

  it("leave out Add to chat, which bb's menu has already", async () => {
    const add = button(ANSWER, "Reply in side chat").cloneNode(true) as HTMLButtonElement;
    add.setAttribute("aria-label", "Add to chat");
    bar(ANSWER).prepend(add);
    hidden = [message("Add to chat"), message("Reply in side chat")].map(keyOf);
    const { labels, openMenu } = await open();
    await openMenu(ANSWER);
    expect(labels(ANSWER)).toEqual(["Reply in side chat"]);
  });

  it("stay in place, disabled, while their button is gone from the open bar", async () => {
    const { rows, openMenu } = await open();
    await openMenu(ANSWER);
    const shown = () => rows(ANSWER).map((row) => [row.label, row.disabled]);
    const unread = button(ANSWER, "Mark unread from here");
    unread.remove();
    await waitFor(() => expect(shown()).toEqual([["Mark unread from here", true], ["Reply in side chat", false]]));
    bar(ANSWER).prepend(unread);
    await waitFor(() => expect(shown()).toEqual([["Mark unread from here", false], ["Reply in side chat", false]]));
  });

  it("stay when bb gives a message being sent its final id", async () => {
    const { labels, openMenu } = await open();
    await openMenu(QUESTION);
    bar(QUESTION).closest("[data-timeline-row-id]")!.setAttribute("data-timeline-row-id", "thr_a:user:3");
    await waitFor(() => expect(labels("thr_a:user:3")).toEqual(["Edit message"]));
  });

  it("take every button switched off, and none switched off on selected text only", async () => {
    const all = ["Copy message", "Mark unread from here", "Translate", "Save note", "Reply in side chat"];
    for (const label of ["Translate", "Save note", "Quote"]) {
      const added = button(ANSWER, "Reply in side chat").cloneNode(true) as HTMLButtonElement;
      added.setAttribute("aria-label", label);
      button(ANSWER, "Reply in side chat").before(added);
    }
    hidden = [...all.map(message), { surface: "selection", pluginId: null, label: "Quote" } as const].map(keyOf);
    const { labels, openMenu } = await open();
    await openMenu(ANSWER);
    expect(labels(ANSWER)).toEqual(all);
  });

  it("follow the button's disabled state", async () => {
    const { rows, openMenu } = await open();
    await openMenu(QUESTION);
    expect(rows(QUESTION)[0]).toMatchObject({ disabled: false });
    button(QUESTION, "Edit message").disabled = true;
    await waitFor(() => expect(rows(QUESTION)[0]).toMatchObject({ disabled: true }));
  });

  it("have the button's icon, or its plugin's where bb draws that", async () => {
    const { rows, openMenu } = await open();
    await openMenu(ANSWER);
    const [unread, reply] = rows(ANSWER);
    expect(reply!.icon).toBe("MessageSquare");
    const Icon = app.icons.find((icon) => icon.name === unread!.icon)!.component;
    expect(render(<Icon />).container.querySelector("i")!.dataset.plugin).toBe("mark-unread");
  });

  it("pass on the keys held for the click, which can open a split", async () => {
    const { rows, openMenu } = await open();
    await openMenu(ANSWER);
    const clicked = vi.fn();
    button(ANSWER, "Reply in side chat").addEventListener("click", clicked);
    const choose = async (init: MouseEventInit) => {
      const row = document.body.appendChild(document.createElement("div"));
      row.addEventListener("click", () => void rows(ANSWER)[1]!.run({ invokedFrom: "menu", confirm: () => {} }));
      row.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }));
      row.remove();
    };
    await choose({ ctrlKey: true });
    await choose({ metaKey: true });
    await choose({});
    expect(clicked.mock.calls.map(([event]) => [event.ctrlKey, event.metaKey])).toEqual([
      [true, false],
      [false, true],
      [false, false],
    ]);
  });

  it("click the button of the pane whose menu is open, even once it closes", async () => {
    const second = bar(ANSWER).closest("[data-timeline-row-id]")!.cloneNode(true) as HTMLElement;
    document.body.append(second);
    const first = vi.fn();
    const other = vi.fn();
    button(ANSWER, "Mark unread from here").addEventListener("click", first);
    button(ANSWER, "Mark unread from here", second).addEventListener("click", other);
    const { data, rows } = await open();
    const menu = bar(ANSWER, second).parentElement!;
    menu.setAttribute("data-menu-open", "");
    await waitFor(() => expect((data.result.current[0] as { messageId: string }).messageId).toBe(ANSWER));
    const [row] = rows(ANSWER);
    menu.removeAttribute("data-menu-open");
    await row!.run({ invokedFrom: "menu", confirm: () => {} });
    expect(other).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    // The rows outlast the menu's fade, then go.
    expect(rows(ANSWER)).toHaveLength(2);
    await waitFor(() => expect(rows(ANSWER)).toEqual([]));
  });

  it("copy the message as it reads now, every time", async () => {
    hidden = [keyOf(message("Copy message"))];
    const { view, rows, openMenu } = await open();
    await openMenu(ANSWER);
    for (const now of ["Initial", "Expanded"]) {
      text = now;
      await rows(ANSWER)[0]!.run({ invokedFrom: "menu", confirm: () => {} });
    }
    expect(view.inspection.experimental_clipboardWrites).toEqual([{ text: "Initial" }, { text: "Expanded" }]);
  });

  it("stay away on a compact screen, where bb's menu has the buttons already", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(max-width: 767px)" }));
    const { labels, openMenu } = await open();
    await openMenu(ANSWER);
    expect(labels(ANSWER)).toEqual([]);
  });

  it("stay in an open menu when another window switches a different button on", async () => {
    const { view, labels, openMenu } = await open();
    await openMenu(ANSWER);
    hidden = [message("Reply in side chat"), message("Mark unread from here")].map(keyOf);
    await view.emitRealtime(CHANGED, null);
    await waitFor(() => expect(getComputedStyle(button(QUESTION, "Edit message")).display).not.toBe("none"));
    expect(labels(ANSWER)).toEqual(["Mark unread from here", "Reply in side chat"]);
  });

  it("stay in place when another window switches one on, until the next menu", async () => {
    const { view, rows, labels, openMenu } = await open();
    await openMenu(ANSWER);
    hidden = [message("Reply in side chat"), message("Copy message")].map(keyOf);
    await view.emitRealtime(CHANGED, null);
    await waitFor(() => expect(labels(ANSWER)).toEqual(["Mark unread from here", "Reply in side chat", "Copy message"]));
    expect(rows(ANSWER).map((row) => row.disabled)).toEqual([true, false, false]);
    bar(ANSWER).parentElement!.removeAttribute("data-menu-open");
    await waitFor(() => expect(labels(ANSWER)).toEqual([]));
    await openMenu(ANSWER);
    expect(labels(ANSWER)).toEqual(["Copy message", "Reply in side chat"]);
  });

  it("do not carry over from a message whose menu was open before", async () => {
    const { view, labels, openMenu } = await open();
    await openMenu(QUESTION);
    hidden = [];
    await view.emitRealtime(CHANGED, null);
    await waitFor(() => expect(labels(QUESTION)).toEqual([]));
    bar(QUESTION).parentElement!.removeAttribute("data-menu-open");
    bar(ANSWER).parentElement!.setAttribute("data-menu-open", "");
    hidden = [keyOf(message("Copy message"))];
    await view.emitRealtime(CHANGED, null);
    await waitFor(() => expect(labels(ANSWER)).not.toEqual([]));
    expect(labels(ANSWER)).toEqual(["Copy message"]);
  });

  it("go away when no button is off any more", async () => {
    const { view, labels, openMenu } = await open();
    await openMenu(ANSWER);
    hidden = [];
    await view.emitRealtime(CHANGED, null);
    await waitFor(() => expect(labels(ANSWER)).toEqual([]));
  });

  it("never list the menu itself", async () => {
    hidden = [message("Message actions"), message("Copy message")].map(keyOf);
    const { labels, openMenu } = await open();
    await openMenu(ANSWER);
    expect(labels(ANSWER)).toEqual(["Copy message"]);
  });
});
