import { fireEvent, render, screen } from "@testing-library/react";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMediaQuery } from "@/hooks/use-media-query";

import { SidebarNav } from "../sidebar-nav";

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: vi.fn(() => false),
}));

describe("SidebarNav", () => {
  beforeEach(() => {
    vi.mocked(useMediaQuery).mockReturnValue(false);
    useSidebarStore.setState({ isSidebarOpen: true });
    useWorkspaceStore.setState({
      activeWorkspaceId: "ws_personal",
    });
  });

  it("renders pages, graph, trash, calendar and search icons", () => {
    render(
      <MemoryRouter initialEntries={["/workspace/ws_personal"]}>
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /pages/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /graph/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /trash/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /calendar/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /chat/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /search/i })).toBeDefined();
  });

  it("sets correct hrefs for active workspace", () => {
    render(
      <MemoryRouter initialEntries={["/workspace/ws_personal"]}>
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: /pages/i }).getAttribute("href"),
    ).toBe("/workspace/ws_personal");
    expect(
      screen.getByRole("link", { name: /graph/i }).getAttribute("href"),
    ).toBe("/workspace/ws_personal/graph");
    expect(
      screen.getByRole("link", { name: /trash/i }).getAttribute("href"),
    ).toBe("/workspace/ws_personal/trash");
    expect(
      screen.getByRole("link", { name: /calendar/i }).getAttribute("href"),
    ).toBe("/workspace/ws_personal/calendar");
    expect(
      screen.getByRole("link", { name: /chat/i }).getAttribute("href"),
    ).toBe("/workspace/ws_personal/chat");
  });

  it("does not render when there is no active workspace", () => {
    useWorkspaceStore.setState({ activeWorkspaceId: null });

    const { container } = render(
      <MemoryRouter initialEntries={["/"]}>
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(container.firstChild).toBeNull();
  });

  it("closes the sidebar on mobile when clicking header routes", () => {
    vi.mocked(useMediaQuery).mockReturnValue(true);
    useSidebarStore.setState({ isSidebarOpen: true });

    render(
      <MemoryRouter initialEntries={["/workspace/ws_personal"]}>
        <SidebarNav />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("link", { name: /calendar/i }));
    expect(useSidebarStore.getState().isSidebarOpen).toBe(false);

    useSidebarStore.setState({ isSidebarOpen: true });
    fireEvent.click(screen.getByRole("link", { name: /chat/i }));
    expect(useSidebarStore.getState().isSidebarOpen).toBe(false);
  });

  it("keeps the sidebar open on desktop when clicking header routes", () => {
    vi.mocked(useMediaQuery).mockReturnValue(false);
    useSidebarStore.setState({ isSidebarOpen: true });

    render(
      <MemoryRouter initialEntries={["/workspace/ws_personal"]}>
        <SidebarNav />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("link", { name: /calendar/i }));
    expect(useSidebarStore.getState().isSidebarOpen).toBe(true);
  });
});
