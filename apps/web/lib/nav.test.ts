import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { usePathname } from "next/navigation";
import { expect, it, vi } from "vitest";
import { BottomNav, SideNav } from "@/components/Nav";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));

it.each([
  ["/meals", "/meals", 100],
  ["/me", "/me", 400],
  ["/scan", "/me", 400],
  ["/learn/gain", "/learn", 300],
  ["/", "/", 0],
] as const)("marks only %s's section active", (pathname, activeHref, offset) => {
  vi.mocked(usePathname).mockReturnValue(pathname);

  for (const Nav of [BottomNav, SideNav]) {
    const html = renderToStaticMarkup(createElement(Nav));
    const activeHrefs = (html.match(/<a\b[^>]*>/g) ?? [])
      .filter((tag) => /\saria-current="page"/.test(tag))
      .map((tag) => tag.match(/\shref="([^"]+)"/)?.[1]);
    expect(activeHrefs).toEqual([activeHref]);
    expect(html).toContain(`translate${Nav === BottomNav ? "X" : "Y"}(${offset}%)`);
  }
});
