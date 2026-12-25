// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ReadOnlyMarkdown } from "../ReadOnlyMarkdown";
afterEach(cleanup);

it("renders release headings, lists, emphasis, links and code as formatted content", () => {
  const view = render(
    <ReadOnlyMarkdown>
      {
        "# Release\n\n## Changes\n\n- **Fixed** `server.jar`\n- [Docs](https://docs.tyravex.com/guide)\n\n```text\nnode app.js\n```"
      }
    </ReadOnlyMarkdown>,
  );
  expect(
    screen.getByRole("heading", { level: 3, name: "Release" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("heading", { level: 4, name: "Changes" }),
  ).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(view.container.querySelector("strong")?.textContent).toBe("Fixed");
  expect(view.container.querySelector("pre code")?.textContent).toContain(
    "node app.js",
  );
  expect(screen.getByRole("link", { name: "Docs" }).getAttribute("rel")).toBe(
    "noopener noreferrer",
  );
});

it("does not render raw HTML, images or links capable of executing code", () => {
  const view = render(
    <ReadOnlyMarkdown>
      {
        '<script>alert(1)</script>\n\n<img src="https://tracker.invalid/image" onerror="alert(1)">\n\n![tracking](https://tracker.invalid/pixel)\n\n[JS](javascript:alert%281%29) [Data](data:text/html,test) [Relative](/admin) [Credentials](https://admin:password@example.invalid/)'
      }
    </ReadOnlyMarkdown>,
  );
  expect(
    view.container.querySelector("script,img,iframe,form,a[href]"),
  ).toBeNull();
  expect(screen.getByText("JS")).toBeTruthy();
  expect(screen.getByText("Data")).toBeTruthy();
});
