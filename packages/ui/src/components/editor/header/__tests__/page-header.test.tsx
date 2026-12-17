import { fireEvent, render, screen } from "@testing-library/react";
import { createNewBlankDocument } from "@yaad/core/store/document/helpers";
import {
  getDocumentStore,
  removeDocumentStore,
} from "@yaad/core/store/document/use-document-store";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MobileHeaderSlotProvider,
  useMobileHeaderSlot,
} from "@/components/layout/window-header/mobile-header-slot";
import { EditorPageIdProvider } from "@/providers/document-provider";

import { PageHeader } from "../page-header";

vi.mock("react-router", () => ({
  useParams: () => ({ pageId: "page-1" }),
  Link: ({
    children,
    href,
    to,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href?: string;
    to?: string;
  }) => (
    <a href={href ?? to} {...props}>
      {children}
    </a>
  ),
}));

describe("PageHeader", () => {
  beforeEach(() => {
    const store = getDocumentStore("page-1");
    const doc = createNewBlankDocument("page-1");
    doc.icon = "📄";
    store.setState({
      currentDocument: doc,
      _hasHydrated: true,
    });
    useUserStore.getState().clearAuth();
  });

  afterEach(() => {
    removeDocumentStore("page-1");
    useSidebarStore.setState({ pages: {} });
    useUserStore.getState().clearAuth();
  });

  it("renders", () => {
    const { container } = render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );
    const addCoverButton = screen.getByRole("button", {
      name: /add cover|addcover/i,
    });

    expect(addCoverButton).toBeDefined();

    const pageIcon = container.querySelector("#page_icon");

    expect(pageIcon).not.toBeNull();

    const bookmarkButton = screen.getByLabelText(
      /add to bookmarks|addtobookmarks/i,
    );

    expect(bookmarkButton).toBeDefined();
  });

  it("renders saved sidebar title and icon immediately while document is still hydrating", () => {
    useSidebarStore.setState({
      pages: {
        "page-1": {
          childrenIds: [],
          icon: "🚀",
          id: "page-1",
          parentId: null,
          title: "Saved Meeting Title",
        },
      },
    });

    const store = getDocumentStore("page-1");
    store.setState({
      _hasHydrated: false,
      currentDocument: null,
    });

    const { container } = render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    const pageIcon = container.querySelector("#page_icon");

    expect(pageIcon?.textContent).toBe("🚀");

    expect(screen.getByText("Saved Meeting Title")).toBeDefined();
  });

  it("renders cover first, and reveals cover action buttons after the image loads", () => {
    const store = getDocumentStore("page-1");
    const doc = createNewBlankDocument("page-1");
    doc.coverImage = "https://images.unsplash.com/photo-test-cover";
    store.setState({
      currentDocument: doc,
      _hasHydrated: true,
    });

    const { container } = render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    // Cover container is immediately rendered
    const coverContainer = container.querySelector(".animate-page-cover");

    expect(coverContainer).not.toBeNull();

    // Buttons inside cover are not shown before the cover image finishes loading
    expect(screen.queryByText(/change cover|changecover/i)).toBeNull();

    // Trigger image onLoad event
    const img = coverContainer?.querySelector("img");

    expect(img).not.toBeNull();

    fireEvent.load(img!);

    // After cover loads, the buttons inside it appear
    expect(screen.getByText(/change cover|changecover/i)).toBeDefined();
  });

  it("renders title with animate-page-title intro animation class", () => {
    const { container } = render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    const titleElement = container.querySelector(".animate-page-title");

    expect(titleElement).not.toBeNull();
  });

  it("renders exiting title with animate-page-title-outro when pageId changes", () => {
    const store1 = getDocumentStore("page-1");
    const doc1 = createNewBlankDocument("page-1");
    doc1.blocks.root.properties = {
      ...doc1.blocks.root.properties,
      title: [{ text: "First Page Title" }],
    };
    store1.setState({ currentDocument: doc1, _hasHydrated: true });

    const store2 = getDocumentStore("page-2");
    const doc2 = createNewBlankDocument("page-2");
    doc2.blocks.root.properties = {
      ...doc2.blocks.root.properties,
      title: [{ text: "Second Page Title" }],
    };
    store2.setState({ currentDocument: doc2, _hasHydrated: true });

    useSidebarStore.setState({
      pages: {
        "page-1": {
          childrenIds: [],
          icon: "📄",
          id: "page-1",
          parentId: null,
          title: "First Page Title",
        },
        "page-2": {
          childrenIds: [],
          icon: "📄",
          id: "page-2",
          parentId: null,
          title: "Second Page Title",
        },
      },
    });

    const { container, rerender } = render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    expect(screen.getByText("First Page Title")).toBeDefined();

    rerender(
      <EditorPageIdProvider pageId="page-2">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    const outroElement = container.querySelector(".animate-page-title-outro");

    expect(outroElement).not.toBeNull();
    expect(outroElement?.textContent).toBe("First Page Title");

    fireEvent.animationEnd(outroElement!);

    expect(container.querySelector(".animate-page-title-outro")).toBeNull();

    removeDocumentStore("page-2");
  });

  it("does not render sync status, collab presence, or share button when user is not logged in", () => {
    useUserStore.getState().clearAuth();

    render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    // Sync status indicators (saved, offline, syncing) should not be rendered
    expect(screen.queryByTestId("sync-status-saved")).toBeNull();
    expect(screen.queryByTestId("sync-status-offline")).toBeNull();
    expect(screen.queryByTestId("sync-status-syncing")).toBeNull();

    // Collab presence should not be rendered
    expect(screen.queryByText(/offline/i)).toBeNull();

    // Share button should not be rendered
    expect(screen.queryByRole("button", { name: /share/i })).toBeNull();

    // Bookmark button remains available
    expect(
      screen.getByLabelText(/add to bookmarks|addtobookmarks/i),
    ).toBeDefined();
  });

  it("renders sync status, collab presence, and share button when user is logged in", () => {
    useUserStore.setState({
      token: "mock-jwt-token",
      userId: "user-123",
      userName: "Tester",
      email: "test@example.com",
    });

    render(
      <EditorPageIdProvider pageId="page-1">
        <PageHeader />
      </EditorPageIdProvider>,
    );

    // Share button should be rendered
    expect(screen.getByRole("button", { name: /share/i })).toBeDefined();

    // Bookmark button remains rendered
    expect(
      screen.getByLabelText(/add to bookmarks|addtobookmarks/i),
    ).toBeDefined();

    // Offline collab pill is not rendered when working solo (sync status still shows Saved offline)
    expect(screen.getByTestId("sync-status-offline")).toBeDefined();
    expect(screen.queryByText(/^offline$/i)).toBeNull();
  });

  it("portals page actions into the mobile header slot when available and not in side peek", () => {
    useUserStore.setState({
      token: "mock-jwt-token",
      userId: "user-123",
      userName: "Ehsan",
      email: "test@example.com",
    });

    function MobileSlotHost({ children }: { children: React.ReactNode }) {
      const { setSlotElement } = useMobileHeaderSlot();
      useEffect(() => () => setSlotElement(null), [setSlotElement]);
      return (
        <div>
          <div ref={setSlotElement} data-testid="test-mobile-slot" />
          <div data-testid="test-page-canvas">{children}</div>
        </div>
      );
    }

    render(
      <MobileHeaderSlotProvider>
        <MobileSlotHost>
          <EditorPageIdProvider pageId="page-1">
            <PageHeader />
          </EditorPageIdProvider>
        </MobileSlotHost>
      </MobileHeaderSlotProvider>,
    );

    const slot = screen.getByTestId("test-mobile-slot");
    const canvas = screen.getByTestId("test-page-canvas");

    const shareBtn = screen.getByRole("button", { name: /share/i });
    const bookmarkBtn = screen.getByRole("button", {
      name: /add to bookmarks/i,
    });
    const graphLink = screen.getByRole("link", { name: /graph view/i });
    const pageActionsBtn = screen.getByRole("button", {
      name: /page actions/i,
    });
    const addCoverBtn = screen.getByRole("button", { name: /add cover/i });

    expect(slot.contains(shareBtn)).toBe(true);
    expect(slot.contains(bookmarkBtn)).toBe(true);
    expect(slot.contains(graphLink)).toBe(true);
    expect(slot.contains(pageActionsBtn)).toBe(true);

    // Add cover remains quietly inline below the title in the canvas
    expect(canvas.contains(addCoverBtn)).toBe(true);
    expect(canvas.contains(shareBtn)).toBe(false);
  });

  it("keeps actions inside PageHeader instead of portaling when rendered in side peek", () => {
    useUserStore.setState({
      token: "mock-jwt-token",
      userId: "user-123",
      userName: "Ehsan",
      email: "test@example.com",
    });

    function MobileSlotHost({ children }: { children: React.ReactNode }) {
      const { setSlotElement } = useMobileHeaderSlot();
      useEffect(() => () => setSlotElement(null), [setSlotElement]);
      return (
        <div>
          <div ref={setSlotElement} data-testid="test-mobile-slot" />
          <div data-testid="test-side-peek">{children}</div>
        </div>
      );
    }

    render(
      <MobileHeaderSlotProvider>
        <MobileSlotHost>
          <EditorPageIdProvider pageId="page-1">
            <PageHeader
              sidePeekActions={{
                fullPageHref: "/workspace/ws-1/page-1",
                onClose: () => undefined,
              }}
            />
          </EditorPageIdProvider>
        </MobileSlotHost>
      </MobileHeaderSlotProvider>,
    );

    const slot = screen.getByTestId("test-mobile-slot");
    const sidePeek = screen.getByTestId("test-side-peek");
    const shareBtn = screen.getByRole("button", { name: /share/i });

    expect(slot.contains(shareBtn)).toBe(false);
    expect(sidePeek.contains(shareBtn)).toBe(true);
  });
});
