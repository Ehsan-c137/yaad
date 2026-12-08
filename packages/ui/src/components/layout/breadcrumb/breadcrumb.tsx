/* eslint-disable @eslint-react/no-array-index-key */
"use client";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@ui/breadcrumb";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";

import { Link } from "@/components/ui/link";
import { cn } from "@/lib/utils";

import { SidebarToggleButton } from "./sidebar-button";

function BreadcrumbPageSegment({
  pageId,
  untitledLabel,
}: {
  pageId: string;
  untitledLabel: string;
}) {
  const page = useSidebarStore((store) => store.pages[pageId]);
  if (!page) return null;

  return (
    <BreadcrumbItem>
      <BreadcrumbLink
        render={<a href={`/${page.id}`}>{page.title || untitledLabel}</a>}
      />
    </BreadcrumbItem>
  );
}

export function BreadcrumbDemo() {
  const { t } = useTranslation(["sidebar", "common"]);
  const { pathname } = useLocation();
  const segments = pathname.split("/");
  const untitledLabel = t("common:untitled");

  return (
    <Breadcrumb
      className={cn("toolbar", "flex min-h-11 w-full items-center gap-2 px-3")}
    >
      <SidebarToggleButton />
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href="/">{t("sidebar:home")}</Link>} />
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        {segments.map((segment, i) =>
          i === 0 ? null : (
            <BreadcrumbPageSegment
              key={`${segment}-${i}`}
              pageId={segment}
              untitledLabel={untitledLabel}
            />
          ),
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
