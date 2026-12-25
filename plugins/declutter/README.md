# Declutter

Every plugin you install can add a control to the thread header, a banner
above the composer, a button on every message, or a button on the bar over
selected text. bb has no setting to choose among them: the sidebar footer has a
More menu, but these four surfaces show everything that is registered. Declutter
gives you a switch for each one, bb's own included. A message button you switch
off moves to the message's … menu, so it stays in reach.

## Install

```sh
bb plugin install "git:https://github.com/matthewdias/bb-plugins.git@*" \
  --subdirectory plugins/declutter --tag-prefix declutter/
```

With `--tag-prefix`, the range `*` resolves to the newest `declutter/vX.Y.Z`
tag, so this line stays correct as the plugin releases and `bb plugin update`
follows it.

## Use

Open the list one of two ways:

- **Beside the thread.** Run **Declutter: choose which actions and banners
  show** from the palette (Mod+Shift+P), or pick **Declutter** from the right
  panel's new-tab list. The thread stays in view, so each switch shows its
  effect as you flip it.
- **In Settings.** Settings → Installed plugins → Declutter.

The list has four groups, each in the order you see on screen and with each
control's own icon:

| Group | What is in it |
| --- | --- |
| At the top of a thread | Each plugin's control, and bb's own buttons: Thread actions, Open in your editor, Commit, Close pane, Show right panel |
| Above the prompt box | One row per plugin that draws a banner there |
| Under each message | Every button in a message's action bar, bb's and plugins' alike |
| On selected text | Every button on the bar over selected text, such as Add to chat |

Switch a row off and it is hidden in every window and on every device. A message
action leaves the bar and joins the message's … menu instead. **Show
everything** at the bottom turns them all back on.

The list fills in as you use bb: each window notes what it has on screen, so a
control appears once you have opened a thread that shows it. A banner that
only appears sometimes, such as one for a pull request, is listed after it has
shown once. A selection-bar button is listed after you have selected some text.

## Good to know

- **The menu row is the button.** Choosing it clicks the hidden button, except
  Copy message, which copies for itself so it can say so. On a narrow screen or
  pane, bb already lists bar buttons in the … menu, so Declutter adds no second
  row. One menu takes up to 16 of them.
- **Add to chat gets no row.** bb's menu always has its own, which quotes the
  message. A plugin's button by that name, such as Inline Comments', may do
  something else, and that is out of reach while it is off.
- **Hidden, not disabled.** The plugin still runs. Its keyboard shortcuts and
  palette commands still work.
- **The selection bar is one control.** bb uses it over messages, files, diffs
  and the terminal, so a button you hide is gone from all of them.
- **Banners go by plugin.** bb does not mark which of a plugin's banners is
  which, so a plugin with two banners has one switch for both.
- **bb's own banners are not listed.** Only plugin banners carry a marker.
- **A button whose name changes is two rows.** Show right panel and Hide right
  panel are separate rows, because bb gives them different names.
- **Hiding Thread actions or Message actions hides their menus too.** Rename,
  archive, fork and Add to chat live behind them, and so do the message buttons
  you switched off.

## How it works

bb draws every registered header control, banner, message action and
selection-bar button, so the only lever is CSS. Declutter keeps one stylesheet
that sets `display: none` on what you switched off, keyed on attributes bb sets
on purpose: the
`data-bb-plugin` wrapper around each plugin's control, the `aria-label` on each
button, and data hooks on the header, the composer and each message. A
message's action bar has no hook of its own, so it is found by the Message
actions button every bar ends with. It never matches on class names, or on
anything another plugin adds. Two cases need script: a header button named only
by its text, such as Commit, and the selection bar's buttons are tagged by the
overlay while they are hidden. The menu rows are bb's own message actions, which
Declutter registers ahead of time and fills in while a menu is open.

The catalog of what has been seen, with each control's icon and place, and the
list of what is hidden are kept on the server, so every window agrees, and the
hidden list is also cached in the browser so a reload hides things before the
server answers.

If a bb release renames one of those attributes, the cost is that the item
shows again, not a broken app. The real fix is a bb setting for these
surfaces, like the sidebar footer's More menu; until then this fills the gap.
