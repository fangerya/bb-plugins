// Declutter — app entry.
//
// The overlay hides what you chose and notices new things to choose from (see
// src/overlay.tsx), and src/menu.tsx keeps message buttons in the message's menu.
// The choosing happens in one list, reachable two ways: the plugin's settings
// page, and a thread panel tab, where the thread stays in view while you flip
// switches.
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { Customize, OwnersIcon, PLUGIN_ICON } from "./src/customize";
import { registerMenu } from "./src/menu";
import { DeclutterOverlay } from "./src/overlay";

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "declutter", component: DeclutterOverlay });
  registerMenu(app);
  app.experimental_icons.register({ name: PLUGIN_ICON, component: OwnersIcon });

  app.slots.settingsSection({
    id: "customize",
    title: "What shows",
    description:
      "Every button and banner that bb and your plugins have shown in these four places so far. Switch one off to hide it in every window.",
    component: Customize,
  });

  const tab = { id: "customize", context: { kind: "thread" }, availability: "action" } as const;
  app.slots.experimental_tab({
    ...tab,
    title: "Declutter",
    icon: "EyeOff",
    component: Customize,
  });

  app.commands.register({
    id: "customize",
    title: "Declutter: choose which actions and banners show",
    isAvailable: ({ threadId }) => threadId !== null,
    run: ({ panel }) => {
      panel.openTab({ tab });
    },
  });
});
