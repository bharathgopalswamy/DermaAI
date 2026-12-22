import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import API from "../api/axios";
import ProtectedImage from "./ProtectedImage";

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:local-1");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

describe("ProtectedImage", () => {
  test("fetches the image with the login token and shows it from a local URL", async () => {
    const get = vi.spyOn(API, "get").mockResolvedValue({ data: new Blob(["x"], { type: "image/jpeg" }) });
    const { unmount } = render(<ProtectedImage src="/api/scans/abc/image" alt="Skin scan" />);

    expect(await screen.findByRole("img", { name: "Skin scan" })).toHaveAttribute("src", "blob:local-1");
    expect(get).toHaveBeenCalledWith("/scans/abc/image", { responseType: "blob" });
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local-1");
  });

  test("shows a fallback when the image can't be loaded (not yours, or deleted)", async () => {
    vi.spyOn(API, "get").mockRejectedValue(new Error("404"));
    render(<ProtectedImage src="/api/scans/abc/image" alt="Skin scan" fallback="Image not available" />);
    await waitFor(() => expect(screen.getByText("Image not available")).toBeInTheDocument());
  });

  test("shows the fallback without a request when there is no image", () => {
    const get = vi.spyOn(API, "get");
    render(<ProtectedImage src={null} alt="Skin scan" fallback="No image" />);
    expect(screen.getByText("No image")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
