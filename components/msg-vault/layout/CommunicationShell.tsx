"use client";

import type { ReactNode } from "react";
import {
  CommunicationGrid,
  CommunicationMainPane,
  CommunicationListColumn,
} from "@/components/ui/msg-vault";

/** Two-column messenger shell: conversation list + chat pane. */
export function CommunicationShell({
  statusBar,
  list,
  main,
}: {
  statusBar: ReactNode;
  list: ReactNode;
  main: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-col gap-2">
      {statusBar}
      <CommunicationGrid>
        <CommunicationListColumn>{list}</CommunicationListColumn>
        <CommunicationMainPane>{main}</CommunicationMainPane>
      </CommunicationGrid>
    </div>
  );
}
