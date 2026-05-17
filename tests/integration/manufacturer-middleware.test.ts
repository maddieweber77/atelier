import { describe, it, expect } from "vitest";

/**
 * Tests for manufacturer portal middleware route protection logic.
 * Mirrors the path-checking logic in src/middleware.ts.
 */

interface MiddlewareResult {
  action: "redirect" | "json_error" | "pass_through";
  redirectTo?: string;
  status?: number;
}

/**
 * Simulates the middleware decision logic for a given path and token validity.
 */
function simulateMiddleware(
  pathname: string,
  hasValidToken: boolean
): MiddlewareResult {
  // Manufacturer portal page protection
  if (pathname.startsWith("/manufacturer-portal")) {
    const isPublicPage =
      pathname === "/manufacturer-portal/login" ||
      pathname.startsWith("/manufacturer-portal/setup");

    if (!isPublicPage && !hasValidToken) {
      return { action: "redirect", redirectTo: "/manufacturer-portal/login" };
    }
    return { action: "pass_through" };
  }

  // Manufacturer portal API protection
  if (pathname.startsWith("/api/manufacturer-portal")) {
    const isAuthRoute = pathname.startsWith("/api/manufacturer-portal/auth");

    if (!isAuthRoute && !hasValidToken) {
      return { action: "json_error", status: 401 };
    }
    return { action: "pass_through" };
  }

  // All other routes pass through
  return { action: "pass_through" };
}

describe("Middleware: manufacturer-portal page protection", () => {
  it("/manufacturer-portal/ without token → redirect to login", () => {
    const result = simulateMiddleware("/manufacturer-portal", false);
    expect(result.action).toBe("redirect");
    expect(result.redirectTo).toBe("/manufacturer-portal/login");
  });

  it("/manufacturer-portal/orders/abc without token → redirect to login", () => {
    const result = simulateMiddleware("/manufacturer-portal/orders/abc", false);
    expect(result.action).toBe("redirect");
    expect(result.redirectTo).toBe("/manufacturer-portal/login");
  });

  it("/manufacturer-portal/login without token → allowed through", () => {
    const result = simulateMiddleware("/manufacturer-portal/login", false);
    expect(result.action).toBe("pass_through");
  });

  it("/manufacturer-portal/setup/some-token without token → allowed through", () => {
    const result = simulateMiddleware(
      "/manufacturer-portal/setup/abc123",
      false
    );
    expect(result.action).toBe("pass_through");
  });

  it("/manufacturer-portal/ with valid token → passes through", () => {
    const result = simulateMiddleware("/manufacturer-portal", true);
    expect(result.action).toBe("pass_through");
  });

  it("/manufacturer-portal/orders/abc with valid token → passes through", () => {
    const result = simulateMiddleware("/manufacturer-portal/orders/abc", true);
    expect(result.action).toBe("pass_through");
  });
});

describe("Middleware: manufacturer-portal API protection", () => {
  it("/api/manufacturer-portal/orders without token → 401", () => {
    const result = simulateMiddleware(
      "/api/manufacturer-portal/orders",
      false
    );
    expect(result.action).toBe("json_error");
    expect(result.status).toBe(401);
  });

  it("/api/manufacturer-portal/orders/abc without token → 401", () => {
    const result = simulateMiddleware(
      "/api/manufacturer-portal/orders/abc",
      false
    );
    expect(result.action).toBe("json_error");
    expect(result.status).toBe(401);
  });

  it("/api/manufacturer-portal/auth/login without token → allowed through", () => {
    const result = simulateMiddleware(
      "/api/manufacturer-portal/auth/login",
      false
    );
    expect(result.action).toBe("pass_through");
  });

  it("/api/manufacturer-portal/auth/setup without token → allowed through", () => {
    const result = simulateMiddleware(
      "/api/manufacturer-portal/auth/setup",
      false
    );
    expect(result.action).toBe("pass_through");
  });

  it("/api/manufacturer-portal/auth/me without token → allowed through (auth routes)", () => {
    const result = simulateMiddleware(
      "/api/manufacturer-portal/auth/me",
      false
    );
    expect(result.action).toBe("pass_through");
  });

  it("/api/manufacturer-portal/orders with valid token → passes through", () => {
    const result = simulateMiddleware(
      "/api/manufacturer-portal/orders",
      true
    );
    expect(result.action).toBe("pass_through");
  });
});

describe("Middleware: admin routes unaffected", () => {
  it("/orders → passes through regardless of token", () => {
    expect(simulateMiddleware("/orders", false).action).toBe("pass_through");
    expect(simulateMiddleware("/orders", true).action).toBe("pass_through");
  });

  it("/api/orders → passes through regardless of token", () => {
    expect(simulateMiddleware("/api/orders", false).action).toBe("pass_through");
    expect(simulateMiddleware("/api/orders", true).action).toBe("pass_through");
  });

  it("/login → passes through regardless of token", () => {
    expect(simulateMiddleware("/login", false).action).toBe("pass_through");
  });

  it("/api/clients → passes through regardless of token", () => {
    expect(simulateMiddleware("/api/clients", false).action).toBe("pass_through");
  });

  it("/api/manufacturers → passes through regardless of token", () => {
    expect(simulateMiddleware("/api/manufacturers", false).action).toBe("pass_through");
  });

  it("/api/dashboard → passes through regardless of token", () => {
    expect(simulateMiddleware("/api/dashboard", false).action).toBe("pass_through");
  });

  it("/ (root dashboard) → passes through regardless of token", () => {
    expect(simulateMiddleware("/", false).action).toBe("pass_through");
  });
});
