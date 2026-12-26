// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import Block from "./block";
import { BlockHighlightContext } from "./highlight-context";

import { renderWithProviders } from "test-utils/render-with-providers";

describe("components/services/widget/block", () => {
  it("renders a placeholder when value is undefined", () => {
    const { container } = renderWithProviders(<Block label="some.label" />, { settings: {} });

    // Value slot is rendered as "-" while loading.
    expect(container.textContent).toContain("-");
    expect(container.textContent).toContain("some.label");
  });

  it("sets highlight metadata when a rule matches", () => {
    const highlightConfig = {
      levels: { danger: "danger-class" },
      fields: {
        foo: {
          numeric: { when: "gt", value: 10, level: "danger" },
        },
      },
    };

    const { container } = renderWithProviders(
      <BlockHighlightContext.Provider value={highlightConfig}>
        <Block label="foo.label" field="foo" value="11" />
      </BlockHighlightContext.Provider>,
      { settings: {} },
    );

    const el = container.querySelector(".service-block");
    expect(el).not.toBeNull();
    expect(el.getAttribute("data-highlight-level")).toBe("danger");
    expect(el.className).toContain("danger-class");
  });

  it("prefers highlightValue over the rendered value for numeric highlighting", () => {
    const highlightConfig = {
      levels: { warn: "warn-class" },
      fields: {
        foo: {
          numeric: { when: "gt", value: 5, level: "warn" },
        },
      },
    };

    const { container } = renderWithProviders(
      <BlockHighlightContext.Provider value={highlightConfig}>
        <Block label="foo.label" field="foo" value="5.791 ms" highlightValue={5.791} />
      </BlockHighlightContext.Provider>,
      { settings: {} },
    );

    const el = container.querySelector(".service-block");
    expect(el).not.toBeNull();
    expect(el.getAttribute("data-highlight-level")).toBe("warn");
    expect(el.className).toContain("warn-class");
  });

  it("applies compact single-line styling when compact is true", () => {
    const { container } = renderWithProviders(<Block label="mem.label" value="1531 MB / 5925 MB" compact />, {
      settings: {},
    });

    const el = container.querySelector(".service-block");
    expect(el).not.toBeNull();
    expect(el.className).toContain("flex-[1.6]");
    expect(el.className).not.toContain("flex-1 ");

    const valueEl = container.querySelector(".service-block > div:first-child");
    expect(valueEl).not.toBeNull();
    expect(valueEl.className).toContain("text-[10px]");
    expect(valueEl.className).toContain("leading-5");
    expect(valueEl.className).toContain("whitespace-nowrap");
  });

  it("renders title tooltip on the block container when title is provided", () => {
    const { container } = renderWithProviders(<Block label="mem.label" value="26%" title="1545 MB / 5925 MB" />, {
      settings: {},
    });

    const el = container.querySelector(".service-block");
    expect(el).not.toBeNull();
    expect(el.getAttribute("title")).toBe("1545 MB / 5925 MB");
  });
});
