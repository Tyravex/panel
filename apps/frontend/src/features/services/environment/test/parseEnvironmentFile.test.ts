import { describe, expect, it } from "vitest";
import { parseEnvironmentFile } from "../parseEnvironmentFile";

describe("Environment file import", () => {
  it("imports CRLF, comments and quoted values without evaluating shell syntax", () => {
    expect(
      parseEnvironmentFile(
        '# comment\r\nTOKEN="a=b"\r\nexport MESSAGE=hello # comment\nCMD=$(echo secret)\nEMPTY=',
      ),
    ).toEqual({
      TOKEN: "a=b",
      MESSAGE: "hello",
      CMD: "$(echo secret)",
      EMPTY: "",
    });
  });
  it("rejects malformed input, nul bytes and oversized files", () => {
    expect(() => parseEnvironmentFile("not-a-key=x")).toThrow();
    expect(() => parseEnvironmentFile("KEY=x\0")).toThrow();
    expect(() => parseEnvironmentFile("KEY=" + "x".repeat(65536))).toThrow();
  });
  it("rejects duplicate names instead of silently replacing values", () => {
    expect(() => parseEnvironmentFile("TOKEN=one\nTOKEN=two")).toThrow(
      "DUPLICATE_ENV_KEY",
    );
  });
  it("preserves quoted hashes and literal escapes and supports comments after quotes", () => {
    expect(
      parseEnvironmentFile(
        'TEXT="hello # world" # comment\nESCAPE=\\n\nEMPTY=""',
      ),
    ).toEqual({ TEXT: "hello # world", ESCAPE: "\\n", EMPTY: "" });
    expect(() => parseEnvironmentFile('TEXT="unclosed')).toThrow(
      "INVALID_ENV_FILE",
    );
  });
});
