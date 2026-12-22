import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, test } from "vitest";
import RequireAuth from "./RequireAuth";

function renderAt(path, roles) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/dashboard" element={<RequireAuth roles={["user"]}><p>Patient dashboard</p></RequireAuth>} />
        <Route path="/doctor-dashboard" element={<RequireAuth roles={["doctor"]}><p>Doctor dashboard</p></RequireAuth>} />
        <Route path="/private" element={<RequireAuth roles={roles}><p>Private page</p></RequireAuth>} />
      </Routes>
    </MemoryRouter>
  );
}

function signIn(role) {
  localStorage.setItem("token", "t");
  localStorage.setItem("currentUser", JSON.stringify({ _id: "1", name: "Ana", role }));
}

afterEach(() => localStorage.clear());

describe("RequireAuth", () => {
  test("sends a signed-out visitor to the login page", () => {
    renderAt("/private", ["user"]);
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  test("a saved user without a token counts as signed out", () => {
    localStorage.setItem("currentUser", JSON.stringify({ role: "user" }));
    renderAt("/private", ["user"]);
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  test("shows the page to the right role", () => {
    signIn("user");
    renderAt("/private", ["user"]);
    expect(screen.getByText("Private page")).toBeInTheDocument();
  });

  test("sends a doctor on a patient page to the doctor dashboard, and the reverse", () => {
    signIn("doctor");
    renderAt("/private", ["user"]);
    expect(screen.getByText("Doctor dashboard")).toBeInTheDocument();
  });

  test("a patient on a doctor page goes to the patient dashboard", () => {
    signIn("user");
    renderAt("/private", ["doctor"]);
    expect(screen.getByText("Patient dashboard")).toBeInTheDocument();
  });
});
