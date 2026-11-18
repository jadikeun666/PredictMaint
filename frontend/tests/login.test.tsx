import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { clearTokens } from "../src/api/client";
import { fakeRes, mockFetch } from "./helpers";

beforeEach(() => clearTokens());
afterEach(() => vi.unstubAllGlobals());

describe("login", () => {
  it("pengguna belum masuk melihat form login", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Masuk" })).toBeTruthy();
  });

  it("password salah menampilkan pesan dari code galat", async () => {
    mockFetch(() => fakeRes(401, { code: "no_active_account", detail: "No active account" }));
    render(<App />);
    fireEvent.change(await screen.findByLabelText("Username"), { target: { value: "u" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "p" } });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
    expect(await screen.findByText("Username atau password salah.")).toBeTruthy();
  });
});
