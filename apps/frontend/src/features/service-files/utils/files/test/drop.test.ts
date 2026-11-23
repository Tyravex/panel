// @vitest-environment jsdom
import { expect, it } from "vitest";
import { readDroppedFiles } from "../drop";
it("rejects a whole Windows virtual ZIP batch before uploads begin", async () => {
  const transfer = {
    items: [],
    files: [new File(["bot"], "bot.js"), new File([], "download")],
  } as unknown as DataTransfer;
  await expect(readDroppedFiles(transfer)).rejects.toThrow(
    "VIRTUAL_FILES_DROP_UNSUPPORTED",
  );
});
it("retains real filenames and legitimate empty files", async () => {
  const files = [new File([], ".gitignore"), new File(["bot"], "bot.js")];
  const result = await readDroppedFiles({
    items: [],
    files,
  } as unknown as DataTransfer);
  expect(result.files.map((file) => file.name)).toEqual([
    ".gitignore",
    "bot.js",
  ]);
});
