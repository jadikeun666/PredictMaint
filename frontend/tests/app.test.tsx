import { render, screen } from "@testing-library/react";
import App from "../src/App";

describe("App", () => {
  it("menampilkan judul level 1", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "PredictMaint" })).toBeTruthy();
  });
});
