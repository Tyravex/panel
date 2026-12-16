export interface ProjectFilesState {
  updatedAt: string;
  sourceType: string;
  editable: boolean;
  files: ProjectFile[];
  blockers: string[];
}

/** Integrity metadata only: file bytes are transferred through the dedicated project-file endpoints. */
export interface ProjectFile {
  path: string;
  size: number;
  sha256: string;
}

export interface ProjectFilesManifest {
  revision: string;
  files: ProjectFile[];
}
