import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App";

vi.mock("../src/shared/api", () => ({
  fetchHealth: vi.fn().mockResolvedValue({
    data: {
      status: "ok",
      service: "real-estate-management-backend",
      wave: "wave-0-scaffolding",
      timestamp: "2026-12-17T00:00:00.000Z",
      database: {
        ok: true,
        journalMode: "wal",
        foreignKeys: 1,
        fts5Supported: true,
      },
    },
  }),
}));

describe("Wave 0 Frontend Scaffolding", () => {
  it("renders Vietnamese scaffolding title and backend health status", async () => {
    render(<App />);
    expect(
      screen.getByText(/Real Estate CRM & Property Source Management/i),
    ).toBeTruthy();
    expect(await screen.findByText("OK")).toBeTruthy();
    expect(await screen.findByText("wal")).toBeTruthy();
  });
});
