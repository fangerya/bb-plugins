// bb's markup for the surfaces, cut down to the attributes
// Declutter reads. Taken from a live thread view: the header's plugin controls
// and bb's own buttons, the composer with its banner column, and one message's
// action bar. The second message is as the Chat Timestamps plugin leaves one:
// it writes its attribute on the action bar, which bb itself leaves bare.
export const BB_MARKUP = `
<header>
  <div data-testid="app-page-header-content-row">
    <div>
      <p><span>Customize thread header actions</span></p>
      <span><button aria-label="Thread actions">…</button></span>
    </div>
    <div>
      <div data-thread-header-workflow-actions>
        <div data-bb-plugin-root data-bb-plugin="side-chats" class="contents">
          <span role="group" aria-label="Side chats"><button aria-label="Open side chat"></button></span>
        </div>
        <div data-bb-plugin-root data-bb-plugin="thread-summary" class="contents">
          <span role="group" aria-label="Thread Summary">
            <button aria-label="Git: main → origin/main"></button>
          </span>
        </div>
        <span data-thread-header-responsive-action>
          <span><div><button aria-label="Open workspace in VS Code (⌘ O)"></button></div></span>
          <span><button aria-label="Choose another app to open workspace"></button></span>
        </span>
        <span data-thread-header-responsive-action><button>Commit</button></span>
      </div>
      <div data-thread-header-pane-actions>
        <button aria-label="Close pane"></button>
        <span><button aria-label="Show right panel (⌘ J)"></button></span>
      </div>
    </div>
  </div>
</header>
<main>
  <div data-timeline-row-id="thr_a:assistant:1">
    <div data-message-column>
      <div><p>An answer</p><button aria-label="Copy message">in the answer</button></div>
      <div>
        <div>
          <div>
            <button type="button" aria-label="Copy message"><svg aria-hidden="true" data-icon="Copy" data-icon-root=""></svg></button>
            <button type="button" aria-label="Mark unread from here"><span aria-hidden="true" data-plugin-icon-asset="/api/v1/plugins/mark-unread/assets/icon?h=1" data-icon-root=""></span></button>
            <button type="button" aria-label="Reply in side chat"><svg aria-hidden="true" data-icon="MessageSquare" data-icon-root=""></svg></button>
            <button type="button" aria-label="Message actions" data-no-sidebar-swipe=""><svg aria-hidden="true" data-icon="MoreHorizontal" data-icon-root=""></svg></button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div data-timeline-row-id="thr_a:user:2">
    <div data-message-column>
      <div><p>A question</p></div>
      <div>
        <div data-bb-chat-timestamp="7h ago">
          <div>
            <button type="button" aria-label="Copy message"><svg aria-hidden="true" data-icon="Copy" data-icon-root=""></svg></button>
            <button type="button" aria-label="Edit message"><svg aria-hidden="true" data-icon="Pencil" data-icon-root=""></svg></button>
            <button type="button" aria-label="Message actions" data-no-sidebar-swipe=""><svg aria-hidden="true" data-icon="MoreHorizontal" data-icon-root=""></svg></button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div data-app-composer data-app-composer-role="primary">
    <div>
      <div data-bb-plugin-root data-bb-plugin="follow-up" class="contents"><section aria-label="follow-up">Next</section></div>
      <div data-bb-plugin-root data-bb-plugin="gh-context" class="contents"><div data-gh-context-banner>PR #12</div></div>
    </div>
    <div>
      <form data-promptbox>
        <div data-bb-plugin-root data-bb-plugin="follow-up" class="contents"><button aria-label="Add follow-up"></button></div>
      </form>
    </div>
  </div>
</main>
`;

/**
 * The bar bb 0.52.0 draws over selected text (TimelineSelectionMenu): a wrapper
 * per button, a divider inside every wrapper but the first, and buttons named
 * by their text alone.
 */
export function mountSelectionBar(...labels: string[]): HTMLElement {
  const bar = document.createElement("div");
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Selection actions");
  bar.innerHTML = labels
    .map(
      (label, index) =>
        `<div class="flex items-center">${
          index > 0 ? '<span aria-hidden="true" class="mx-0.5 h-4 w-px bg-border"></span>' : ""
        }<button type="button"><svg aria-hidden="true" data-icon="Zap" data-icon-root=""></svg>${label}</button></div>`,
    )
    .join("");
  document.body.append(bar);
  return bar;
}

export function mountBb(): void {
  document.body.innerHTML = BB_MARKUP;
}

export function mountNewThreadComposer(): void {
  document.body.insertAdjacentHTML("beforeend", `
    <form data-promptbox>
      <div data-plugin-composer-action-plugin="menu-tools" data-plugin-composer-action-placement="overflow">
        <div data-plugin-composer-action="menu"><button aria-label="Menu tools"></button></div>
      </div>
      <div data-plugin-composer-action-plugin="draft-tools" data-plugin-composer-action-placement="inline">
        <div data-plugin-composer-action="insert">
          <div data-bb-plugin="draft-tools"><button aria-label="Insert draft"><svg data-icon="FileText"></svg></button></div>
        </div>
        <div data-plugin-composer-action="clear">
          <div data-bb-plugin="draft-tools"><button aria-label="Clear draft"></button></div>
        </div>
      </div>
      <div data-plugin-composer-action-plugin="snippets" data-plugin-composer-action-placement="inline">
        <div data-plugin-composer-action="pick"><button aria-label="Pick a snippet"></button></div>
      </div>
      <div data-plugin-composer-action-plugin="empty-tools" data-plugin-composer-action-placement="inline">
        <div data-plugin-composer-action="loading"><span>Loading</span></div>
      </div>
      <div data-plugin-composer-action-plugin="draft-tools" data-plugin-composer-action-placement="overflow">
        <div data-plugin-composer-action="export"><button aria-label="Export draft"></button></div>
      </div>
      <div data-bb-plugin="draft-tools"><button aria-label="Other draft control"></button></div>
      <button aria-label="More plugin actions"></button>
      <button aria-label="Voice input"></button>
      <button aria-label="Send"></button>
    </form>
    <div data-plugin-composer-action-plugin="draft-tools" data-plugin-composer-action-placement="inline">
      <div data-plugin-composer-action="review"><button aria-label="Review draft"></button></div>
    </div>
  `);
}

export function allByLabel(label: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`[aria-label="${CSS.escape(label)}"]`)];
}

export function byLabel(label: string): HTMLElement {
  const el = document.querySelector(`[aria-label="${CSS.escape(label)}"]`);
  if (!el) throw new Error(`No element labelled ${label}`);
  return el as HTMLElement;
}

export function byPlugin(selector: string, pluginId: string): HTMLElement {
  const el = document.querySelector(`${selector} [data-bb-plugin="${pluginId}"]`);
  if (!el) throw new Error(`No ${pluginId} under ${selector}`);
  return el as HTMLElement;
}
