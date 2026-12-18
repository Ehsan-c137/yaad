import { fireEvent, render, screen } from "@testing-library/react";
import { ROUTES } from "@yaad/core/constants/routes";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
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
      activeWorkspaceId: DEFAULT_WORKSPACE,
    });
  });

  it("renders pages, graph, trash, calendar and search icons", () => {
    render(
      <MemoryRouter
        initialEntries={[`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}`]}
      >
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /pages/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /markdown/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /graph/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /trash/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /calendar/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /chat/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /search/i })).toBeDefined();
  });

  it("sets correct hrefs for active workspace", () => {
    render(
      <MemoryRouter
        initialEntries={[`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}`]}
      >
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: /pages/i }).getAttribute("href"),
    ).toBe(`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}`);
    expect(
      screen.getByRole("link", { name: /markdown/i }).getAttribute("href"),
    ).toBe(`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}/markdown`);
    expect(
      screen.getByRole("link", { name: /graph/i }).getAttribute("href"),
    ).toBe(`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}/graph`);
    expect(
      screen.getByRole("link", { name: /trash/i }).getAttribute("href"),
    ).toBe(`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}/trash`);
    expect(
      screen.getByRole("link", { name: /calendar/i }).getAttribute("href"),
    ).toBe(`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}/calendar`);
    expect(
      screen.getByRole("link", { name: /chat/i }).getAttribute("href"),
    ).toBe(`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}/chat`);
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
      <MemoryRouter
        initialEntries={[`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}`]}
      >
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
      <MemoryRouter
        initialEntries={[`/${ROUTES.workspace}/${DEFAULT_WORKSPACE}`]}
      >
        <SidebarNav />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("link", { name: /calendar/i }));
    expect(useSidebarStore.getState().isSidebarOpen).toBe(true);
  });
});
