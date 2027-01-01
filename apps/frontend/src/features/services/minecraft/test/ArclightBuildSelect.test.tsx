// @vitest-environment jsdom
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ArclightBuildSelect } from "../ArclightBuildSelect";
describe("Reviewed Arclight loader selection", () => {
  it("shows only reviewed profiles and emits their exact compiled build", () => {
    const change = vi.fn();
    render(
      <ArclightBuildSelect value="" onChange={change} className="field" />,
    );
    const select = screen.getByRole("combobox");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.queryByRole("option", { name: /^Forge/ })).toBeNull();
    fireEvent.change(select, { target: { value: "fabric-1.0.1-8ec9529" } });
    expect(change).toHaveBeenCalledWith("fabric-1.0.1-8ec9529");
  });
});
