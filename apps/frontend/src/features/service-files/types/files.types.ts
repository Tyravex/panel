export type ContextMenu = {
  path: string;
  x: number;
  y: number;
};

export type ExplorerEntry = {
  path: string;
  name: string;
  kind: "folder" | "file";
  size?: string;
  modified: string;
};
