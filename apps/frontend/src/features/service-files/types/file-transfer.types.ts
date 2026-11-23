export type UploadTransfer = {
  id: string;
  name: string;
  progress: number;
  state: "queued" | "uploading" | "complete" | "error";
  detail?: string;
  indeterminate?: boolean;
};
