// The settings list: what it says about each group of switches, and the rows in it.
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { keyOf, type Item } from "../../lib/items";
import { Customize } from "../../src/customize";
import type { rpcContract } from "../../server";

// The SDK's stand-ins do not say which plugin's icon it is, or draw a fallback.
// This bb has a Copy icon, and the ones this plugin registers.
vi.mock("@get-bb/plugin-sdk/app", async (original) => ({
  ...(await original<object>()),
  experimental_PluginIcon: ({ pluginId }: { pluginId: string }) => <i data-plugin={pluginId} />,
  experimental_Icon: ({ name, fallback }: { name: string; fallback: string }) => {
    if (name === "Copy") return <i data-icon={name} />;
    const Registered = app.icons.find((icon) => icon.name === fallback)?.component;
    return Registered ? <Registered /> : <i data-icon="Zap" />;
  },
}));

const app = await loadPluginApp(() => import("../../app"));

afterEach(() => vi.restoreAllMocks());

function render(...items: Item[]) {
  const hidden = new Set<string>();
  return renderSlot<object, typeof rpcContract>({ component: Customize }, {}, {
    rpc: {
      state_get: () => ({ items: items.map((item) => ({ key: keyOf(item), item, firstSeen: 1 })), hidden: [...hidden] }),
      items_report: () => ({ added: 0 }),
      hidden_set: ({ key, hidden: hide }) => {
        if (hide) hidden.add(key);
        else hidden.delete(key);
        return { hidden: [...hidden] };
      },
      hidden_reset: () => {
        hidden.clear();
        return { hidden: [] };
      },
    },
  });
}

it("says where on screen each group is, and which row is the menu itself", async () => {
  render({ surface: "message", pluginId: null, label: "Message actions" });
  const group = within(await screen.findByRole("region", { name: "Under each message" }));
  expect(group.getByText(/^The bar of icons below a message\./)).toBeTruthy();
  expect(group.getByRole("switch", { name: "Show Message actions" })).toBeTruthy();
  expect(group.getByText("The … button. Hiding it hides its menu too.")).toBeTruthy();
  expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
    "At the top of a thread",
    "Above the prompt box",
    "Inside the prompt box",
    "Under each message",
    "On selected text",
  ]);
});

it("switches a plugin's composer actions off and on by plugin name", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ plugins: [{ id: "draft-tools", name: "Draft Tools" }] }),
  );
  const item: Item = { surface: "composer", pluginId: "draft-tools", label: null };
  const { rpcCalls } = render({ ...item, surface: "banner" }, item);
  const group = within(await screen.findByRole("region", { name: "Inside the prompt box" }));
  const toggle = await group.findByRole("switch", { name: "Show Draft Tools", checked: true });
  fireEvent.click(toggle);
  await waitFor(() =>
    expect(rpcCalls).toContainEqual(
      expect.objectContaining({ method: "hidden_set", input: { key: keyOf(item), hidden: true } }),
    ),
  );
  expect(group.getByRole("switch", { name: "Show Draft Tools", checked: false })).toBe(toggle);
  const banners = within(screen.getByRole("region", { name: "Above the prompt box" }));
  expect(banners.getByRole("switch", { name: "Show Draft Tools", checked: true })).toBeTruthy();

  fireEvent.click(toggle);
  await waitFor(() =>
    expect(rpcCalls).toContainEqual(
      expect.objectContaining({ method: "hidden_set", input: { key: keyOf(item), hidden: false } }),
    ),
  );
  expect(group.getByRole("switch", { name: "Show Draft Tools", checked: true })).toBe(toggle);
});

it("saves a switch you flip, and shows it off", async () => {
  const item: Item = { surface: "selection", pluginId: null, label: "Translate" };
  const { rpcCalls } = render({ ...item, surface: "message" }, item);
  const group = within(await screen.findByRole("region", { name: "On selected text" }));
  fireEvent.click(group.getByRole("switch", { name: "Show Translate" }));
  await waitFor(() =>
    expect(rpcCalls).toContainEqual(
      expect.objectContaining({ method: "hidden_set", input: { key: keyOf(item), hidden: true } }),
    ),
  );
});

it("keeps the catalog's order, with what has no place yet last", async () => {
  const icon = { name: "Zap", pluginId: null };
  render(
    { surface: "message", pluginId: null, label: "Not seen since icons" },
    { surface: "message", pluginId: null, label: "Translate", icon },
    { surface: "message", pluginId: null, label: "Copy message", icon },
  );
  const rows = within(await screen.findByRole("region", { name: "Under each message" })).getAllByRole("listitem");
  expect(rows.map((row) => row.textContent)).toEqual(["Translate", "Copy message", "Not seen since icons"]);
});

it("draws the icon a control has on screen, or its plugin's when bb has none by that name", async () => {
  render(
    { surface: "message", pluginId: null, label: "Copy message", icon: { name: "Copy", pluginId: null } },
    { surface: "message", pluginId: null, label: "Mark unread", icon: { name: null, pluginId: "mark-unread" } },
    { surface: "header", pluginId: "summary", label: "Summary", icon: { name: "PropertyNew", pluginId: "summary" } },
  );
  await screen.findByText("Copy message");
  const drawn = (label: string) => ({ ...screen.getByText(label).closest("li")!.querySelector("i")!.dataset });
  expect(drawn("Copy message")).toEqual({ icon: "Copy" });
  expect(drawn("Mark unread")).toEqual({ plugin: "mark-unread" });
  expect(drawn("Summary")).toEqual({ plugin: "summary" });
});
