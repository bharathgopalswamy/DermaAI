import { afterEach, describe, expect, test, vi } from "vitest";
import API, { apiPath, clearSession } from "./axios";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const runRequest = (config) => API.interceptors.request.handlers[0].fulfilled({ headers: {}, ...config });
const runError = (error) => API.interceptors.response.handlers[0].rejected(error);

describe("API client", () => {
  test("sends the saved login token on every request", () => {
    localStorage.setItem("token", "abc.def.ghi");
    expect(runRequest({ url: "/scans" }).headers.Authorization).toBe("Bearer abc.def.ghi");
  });

  test("sends no Authorization header when signed out", () => {
    expect(runRequest({ url: "/doctors" }).headers.Authorization).toBeUndefined();
  });

  test("a 401 clears the saved login; a wrong password at login does not redirect", async () => {
    localStorage.setItem("token", "old");
    localStorage.setItem("currentUser", "{}");
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/dashboard", assign });

    await expect(runError({ config: { url: "/scans" }, response: { status: 401 } })).rejects.toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
    expect(assign).toHaveBeenCalledWith("/login?expired=1");

    assign.mockClear();
    await expect(runError({ config: { url: "/auth/login" }, response: { status: 401 } })).rejects.toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  test("turns server image paths into client paths", () => {
    expect(apiPath("/api/scans/1/image")).toBe("/scans/1/image");
    expect(apiPath("/scans/1/image")).toBe("/scans/1/image");
    expect(apiPath(null)).toBe("");
  });

  test("clearSession forgets the login and the cached scan", () => {
    ["token", "currentUser", "latestScan"].forEach((k) => localStorage.setItem(k, "x"));
    clearSession();
    expect(["token", "currentUser", "latestScan"].map((k) => localStorage.getItem(k))).toEqual([null, null, null]);
  });
});
