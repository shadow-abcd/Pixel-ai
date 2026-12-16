import { createContext, useContext } from "react";
import type { useWorkspaceState } from "./use-workspace-state";

export type WorkspaceValue = ReturnType<typeof useWorkspaceState>;

export const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used within WorkspaceContext.Provider");
  return value;
}
