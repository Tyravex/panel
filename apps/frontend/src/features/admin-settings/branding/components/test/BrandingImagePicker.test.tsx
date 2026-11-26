// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BrandingImagePicker } from "../BrandingImagePicker";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("Branding image picker interaction", () => {
  it.each(["logo", "icon", "background"] as const)(
    "opens %s selection from the whole field and from the keyboard exactly once",
    (kind) => {
      render(
        <BrandingImagePicker
          kind={kind}
          choice={undefined}
          preview={null}
          disabled={false}
          onSelect={vi.fn()}
        />,
      );
      const input = screen.getByLabelText(
        "adminSettings.branding.chooseImage",
      ) as HTMLInputElement;
      const click = vi.spyOn(input, "click");
      const field = screen.getByRole("button", {
        name: `adminSettings.branding.${kind}Picker`,
      });
      fireEvent.click(field);
      expect(click).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(field, { key: "Enter" });
      expect(click).toHaveBeenCalledTimes(2);
      fireEvent.keyDown(field, { key: " " });
      expect(click).toHaveBeenCalledTimes(3);
    },
  );
  it("accepts dropped files and blocks both selection methods while disabled", () => {
    const select = vi.fn();
    const props = {
      kind: "logo" as const,
      choice: undefined,
      preview: null,
      onSelect: select,
    };
    const view = render(<BrandingImagePicker {...props} disabled={false} />);
    const file = new File(["png"], "brand.png", { type: "image/png" });
    const field = screen.getByRole("button", {
      name: "adminSettings.branding.logoPicker",
    });
    fireEvent.drop(field, { dataTransfer: { files: [file] } });
    expect(select).toHaveBeenCalledWith(file);
    view.rerender(<BrandingImagePicker {...props} disabled />);
    const click = vi.spyOn(
      screen.getByLabelText(
        "adminSettings.branding.chooseImage",
      ) as HTMLInputElement,
      "click",
    );
    fireEvent.click(field);
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.drop(field, { dataTransfer: { files: [file] } });
    expect(click).not.toHaveBeenCalled();
    expect(select).toHaveBeenCalledTimes(1);
  });
});
