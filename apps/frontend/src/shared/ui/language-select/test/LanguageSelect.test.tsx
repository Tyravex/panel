// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageSelect } from "../LanguageSelect";

const options = [
  { code: "pl", name: "Polski", enabled: true },
  { code: "en", name: "English", enabled: true },
  { code: "de", name: "Deutsch", enabled: false },
];
afterEach(cleanup);
it("closes the nested language list on Escape without dismissing its parent menu", () => {
  const dismissParent = vi.fn();
  render(
    <div onKeyDown={dismissParent}>
      <LanguageSelect
        appearance="profile"
        options={options}
        value="pl"
        label="Language"
        onChange={vi.fn()}
      />
    </div>,
  );
  const trigger = screen.getByRole("button", { name: "Language" });
  fireEvent.click(trigger);
  const english = screen.getByRole("button", { name: "English" });
  english.focus();
  fireEvent.keyDown(english, { key: "Escape" });
  expect(screen.queryByRole("button", { name: "English" })).toBeNull();
  expect(dismissParent).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(trigger);
});
it("keeps disabled plugin languages unavailable and restores focus after a valid selection", () => {
  const select = vi.fn();
  render(
    <LanguageSelect
      appearance="profile"
      options={options}
      value="pl"
      label="Language"
      disabledLabel="Plugin disabled"
      onChange={select}
    />,
  );
  const trigger = screen.getByRole("button", { name: "Language" });
  fireEvent.click(trigger);
  fireEvent.click(
    screen.getByRole("button", { name: "Deutsch — Plugin disabled" }),
  );
  expect(select).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(select).toHaveBeenCalledExactlyOnceWith("en");
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});
it("preserves long plugin language names and their accessible labels", () => {
  const name = "Português brasileiro — tradução da comunidade";
  render(
    <LanguageSelect
      appearance="profile"
      options={[...options, { code: "pt-BR", name, enabled: true }]}
      value="pt-BR"
      label="Language"
      onChange={vi.fn()}
    />,
  );
  expect(screen.getByTitle(name).textContent).toBe(name);
  fireEvent.click(screen.getByRole("button", { name: "Language" }));
  expect(screen.getByRole("button", { name })).toBeTruthy();
});
