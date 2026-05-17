import { describe, it, expect } from "vitest";

/**
 * Tests for manufacturer portal status transition validation.
 * Manufacturers can ONLY move orders from IN_PRODUCTION → SHIPPED.
 */

interface StatusChangeRequest {
  currentStatus: string;
  newStatus: string;
  trackingNumber?: string;
  shippingCarrier?: string;
}

interface ValidationResult {
  valid: boolean;
  error?: string;
}

function validateManufacturerStatusChange(
  request: StatusChangeRequest
): ValidationResult {
  // Only SHIPPED is allowed as a target status
  if (request.newStatus !== "SHIPPED") {
    return { valid: false, error: "Can only update status to SHIPPED" };
  }

  // Must be currently IN_PRODUCTION or MANUFACTURER_PAID
  if (request.currentStatus !== "IN_PRODUCTION" && request.currentStatus !== "MANUFACTURER_PAID") {
    return {
      valid: false,
      error: "Order must be in IN_PRODUCTION or MANUFACTURER_PAID status to mark as shipped",
    };
  }

  // Tracking number is required
  if (!request.trackingNumber || request.trackingNumber.trim() === "") {
    return {
      valid: false,
      error: "Tracking number is required when marking as shipped",
    };
  }

  return { valid: true };
}

describe("validateManufacturerStatusChange", () => {
  it("allows IN_PRODUCTION → SHIPPED with tracking number", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "SHIPPED",
      trackingNumber: "1Z999AA10",
      shippingCarrier: "UPS",
    });
    expect(result.valid).toBe(true);
  });

  it("rejects IN_PRODUCTION → DELIVERED", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "DELIVERED",
      trackingNumber: "123",
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("SHIPPED");
  });

  it("rejects IN_PRODUCTION → CANCELLED", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "CANCELLED",
    });
    expect(result.valid).toBe(false);
  });

  it("rejects IN_PRODUCTION → DESIGN_IN_PROGRESS", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "DESIGN_IN_PROGRESS",
    });
    expect(result.valid).toBe(false);
  });

  it("rejects SHIPPED → IN_PRODUCTION (no going backwards)", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "SHIPPED",
      newStatus: "IN_PRODUCTION",
    });
    expect(result.valid).toBe(false);
  });

  it("allows MANUFACTURER_PAID → SHIPPED", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "MANUFACTURER_PAID",
      newStatus: "SHIPPED",
      trackingNumber: "123",
    });
    expect(result.valid).toBe(true);
  });

  it("rejects DESIGN_APPROVED → SHIPPED", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "DESIGN_APPROVED",
      newStatus: "SHIPPED",
      trackingNumber: "123",
    });
    expect(result.valid).toBe(false);
  });

  it("requires trackingNumber when moving to SHIPPED", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "SHIPPED",
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Tracking number");
  });

  it("rejects empty tracking number", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "SHIPPED",
      trackingNumber: "   ",
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Tracking number");
  });

  it("allows SHIPPED with tracking but no carrier (carrier optional)", () => {
    const result = validateManufacturerStatusChange({
      currentStatus: "IN_PRODUCTION",
      newStatus: "SHIPPED",
      trackingNumber: "1Z999AA10",
      // no shippingCarrier
    });
    expect(result.valid).toBe(true);
  });
});
