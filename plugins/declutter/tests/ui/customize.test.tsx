// The settings list: what it says about each group of switches, and what a switch does.
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { keyOf, type Item } from "../../lib/items";
import { Customize } from "../../src/customize";
import type { rpcContract } from "../../server";

function render(...items: Item[]) {
  return renderSlot<object, typeof rpcContract>({ component: Customize }, {}, {
    rpc: {
      state_get: () => ({ items: items.map((item) => ({ key: keyOf(item), item, firstSeen: 1 })), hidden: [] }),
      items_report: () => ({ added: 0 }),
      hidden_set: () => ({ hidden: [] }),
      hidden_reset: () => ({ hidden: [] }),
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
    "Under each message",
    "On selected text",
  ]);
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
