import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Shell } from "../src/App";
import { AuthContext } from "../src/auth/auth";
import type { User } from "../src/api/types";

vi.mock("../src/ws/useLive", () => ({ useLive: () => "online" }));

const u: User = { id: "u", username: "t", email: "", first_name: "", last_name: "", role: "ENGINEER", is_active: true, date_joined: "" };
function renderShell() {
  return render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter>
      <AuthContext.Provider value={{ user: u, loading: false, login: async () => {}, logout: () => {} }}><Shell user={u} /></AuthContext.Provider>
    </MemoryRouter></QueryClientProvider>);
}

describe("Shell: landmark dan navigasi keyboard", () => {
  it("main bertarget skip-link dan bisa difokus; nav punya nama", () => {
    renderShell();
    const main = screen.getByRole("main");
    expect(main.id).toBe("main");
    expect(main.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("link", { name: "Lompat ke konten" }).getAttribute("href")).toBe("#main");
    expect(screen.getByRole("navigation", { name: "Navigasi utama" })).toBeTruthy();
  });
  it("indikator koneksi tidak mengklaim Live (data bisa lama); menyebut status koneksi", () => {
    renderShell();
    expect(screen.getByText("Tersambung")).toBeTruthy();
    expect(screen.queryByText("Live")).toBeNull();
  });
  it("skip-link adalah elemen fokus pertama", () => {
    renderShell();
    const first = document.body.querySelector("a, button, input, select, textarea, [tabindex]:not([tabindex='-1'])");
    expect(first?.textContent).toBe("Lompat ke konten");
  });
});
