import { getCurrentWindow } from "@tauri-apps/api/window";
import { WorkspaceLayoutSkeleton } from "@ui/skeleton";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useParams,
} from "react-router";

import { Providers } from "@/providers/providers-index";
import { useWorkspaceStore } from "@/store/use-workspace-store";

const MainLayout = lazy(() =>
  import("@/components/layout/main-layout").then((m) => ({
    default: m.MainLayout,
  })),
);

const HomePage = lazy(() =>
  import("@/components/pages/home-page").then((m) => ({
    default: m.HomePage,
  })),
);

const WorkspaceHomePage = lazy(() =>
  import("@/components/pages/workspace-page").then((m) => ({
    default: m.WorkspaceHomePage,
  })),
);

const EditorShell = lazy(() =>
  import("@/components/editor/editor-shell").then((m) => ({
    default: m.EditorShell,
  })),
);

const TrashPage = lazy(() =>
  import("@/components/pages/trash-page").then((m) => ({
    default: m.TrashPage,
  })),
);

const GraphPage = lazy(() =>
  import("@/components/pages/graph-page").then((m) => ({
    default: m.GraphPage,
  })),
);

const DaymarkCalendar = lazy(() =>
  import("@/components/calendar/daymark-calendar").then((m) => ({
    default: m.DaymarkCalendar,
  })),
);

const Chat = lazy(() =>
  import("@/components/chat/chat").then((m) => ({
    default: m.Chat,
  })),
);

const MarkdownWorkspace = lazy(() =>
  import("@/components/markdown/markdown-workspace").then((m) => ({
    default: m.MarkdownWorkspace,
  })),
);

function WorkspaceHomeRoute() {
  const { workspaceId } = useParams();
  const workspace = useWorkspaceStore((s) =>
    workspaceId ? s.workspaces[workspaceId] : undefined,
  );
  return <WorkspaceHomePage workspace={workspace} />;
}

function WorkspaceGraphRoute() {
  const { workspaceId } = useParams();
  return <GraphPage workspaceId={workspaceId ?? ""} />;
}

function WorkspaceTrashRoute() {
  const { workspaceId } = useParams();
  return <TrashPage workspaceId={workspaceId ?? ""} />;
}

function WorkspacePageRoute() {
  const { pageId } = useParams();
  return <EditorShell key={pageId} pageId={pageId ?? ""} />;
}

function PageGraphRoute() {
  const { workspaceId, pageId } = useParams();
  return <GraphPage workspaceId={workspaceId ?? ""} pageId={pageId} />;
}

function MarkdownSectionRoute() {
  const { workspaceId, noteId } = useParams();
  return (
    <MarkdownWorkspace
      workspaceId={workspaceId ?? DEFAULT_WORKSPACE}
      noteId={noteId}
    />
  );
}

const desktopWindowControls = {
  minimize: () => void getCurrentWindow().minimize(),
  toggleMaximize: () => void getCurrentWindow().toggleMaximize(),
  close: () => void getCurrentWindow().close(),
};

export default function App() {
  return (
    <BrowserRouter>
      <Providers windowControls={desktopWindowControls}>
        <Routes>
          <Route
            element={
              <Suspense fallback={<WorkspaceLayoutSkeleton />}>
                <MainLayout />
              </Suspense>
            }
          >
            <Route path="/" element={<HomePage />} />
            <Route path="/calendar" element={<DaymarkCalendar />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/markdown" element={<MarkdownSectionRoute />} />
            <Route
              path="/workspace/:workspaceId"
              element={<WorkspaceHomeRoute />}
            />
            <Route
              path="/workspace/:workspaceId/markdown"
              element={<MarkdownSectionRoute />}
            />
            <Route
              path="/workspace/:workspaceId/markdown/:noteId"
              element={<MarkdownSectionRoute />}
            />
            <Route
              path="/workspace/:workspaceId/calendar"
              element={<DaymarkCalendar />}
            />
            <Route path="/workspace/:workspaceId/chat" element={<Chat />} />
            <Route
              path="/workspace/:workspaceId/graph"
              element={<WorkspaceGraphRoute />}
            />
            <Route
              path="/workspace/:workspaceId/trash"
              element={<WorkspaceTrashRoute />}
            />
            <Route
              path="/workspace/:workspaceId/:pageId"
              element={<WorkspacePageRoute />}
            />
            <Route
              path="/workspace/:workspaceId/:pageId/graph"
              element={<PageGraphRoute />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Providers>
    </BrowserRouter>
  );
}
