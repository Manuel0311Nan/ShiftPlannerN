import { describe, expect, it } from "vitest";
import { resolverLocalVisible } from "@/domains/scheduling/application/local-visible";

const locales = [{ id: "propio-1" }, { id: "propio-2" }];

describe("resolverLocalVisible", () => {
  it("ResolverLocalVisible_LocalPropio_LoDevuelve", () => {
    expect(resolverLocalVisible(locales, "propio-2")).toBe("propio-2");
  });

  it("ResolverLocalVisible_LocalAjeno_DevuelveElPrimeroVisible", () => {
    expect(resolverLocalVisible(locales, "de-otra-empresa")).toBe("propio-1");
  });

  it("ResolverLocalVisible_SinLocalEnUrl_DevuelveElPrimeroVisible", () => {
    expect(resolverLocalVisible(locales, undefined)).toBe("propio-1");
  });

  it("ResolverLocalVisible_SinLocalesVisibles_DevuelveUndefined", () => {
    expect(resolverLocalVisible([], "de-otra-empresa")).toBeUndefined();
  });
});
