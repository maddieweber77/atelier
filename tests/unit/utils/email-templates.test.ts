import { describe, it, expect } from "vitest";
import {
  invoiceReminder30,
  invoiceReminder45,
  orderShipped,
  orderArrivingToday,
  reorderCheckin,
  invoiceDeliveryResend,
} from "@/lib/email-templates";

const baseVars = {
  contactName: "Emma",
  orderNumber: "ORD-2026-0042",
  productSummary: "24x Long Sleeve Pajama Set",
  invoiceNumber: "1042",
  invoiceTotal: "$3,360.00",
  accountManager: "Jordan",
  paymentTerms: "Net 30",
};

describe("Email templates", () => {
  describe("invoiceReminder30", () => {
    it("includes contact name", () => {
      const { body } = invoiceReminder30(baseVars);
      expect(body).toContain("Emma");
    });

    it("includes invoice number in subject", () => {
      const { subject } = invoiceReminder30(baseVars);
      expect(subject).toContain("1042");
    });

    it("includes payment terms", () => {
      const { body } = invoiceReminder30(baseVars);
      expect(body).toContain("Net 30");
    });

    it("is friendly, not aggressive", () => {
      const { subject } = invoiceReminder30(baseVars);
      expect(subject.toLowerCase()).toContain("friendly");
    });
  });

  describe("invoiceReminder45", () => {
    it("is firmer than 30-day", () => {
      const { subject } = invoiceReminder45(baseVars);
      expect(subject.toLowerCase()).toContain("outstanding");
    });

    it("mentions payment timeline", () => {
      const { body } = invoiceReminder45(baseVars);
      expect(body.toLowerCase()).toContain("payment timeline");
    });
  });

  describe("orderShipped", () => {
    it("includes tracking URL when provided", () => {
      const { body } = orderShipped({ ...baseVars, trackingUrl: "https://track.example.com/123" });
      expect(body).toContain("https://track.example.com/123");
    });

    it("omits tracking line when no URL", () => {
      const { body } = orderShipped({ ...baseVars });
      expect(body).not.toContain("undefined");
    });

    it("includes estimated date when provided", () => {
      const { body } = orderShipped({ ...baseVars, estimatedDate: "Thursday, April 10" });
      expect(body).toContain("April 10");
    });
  });

  describe("orderArrivingToday", () => {
    it("says arriving today in subject", () => {
      const { subject } = orderArrivingToday(baseVars);
      expect(subject.toLowerCase()).toContain("today");
    });
  });

  describe("reorderCheckin", () => {
    it("includes client name in subject", () => {
      const { subject } = reorderCheckin({ ...baseVars, clientName: "Deer Valley" });
      expect(subject).toContain("Deer Valley");
    });

    it("mentions marketing assets", () => {
      const { body } = reorderCheckin({ ...baseVars, clientName: "Deer Valley" });
      expect(body.toLowerCase()).toContain("marketing assets");
    });

    it("mentions reorder option", () => {
      const { body } = reorderCheckin({ ...baseVars, clientName: "Deer Valley" });
      expect(body.toLowerCase()).toContain("reorder");
    });

    it("signs off from account manager", () => {
      const { body } = reorderCheckin({ ...baseVars, clientName: "Deer Valley" });
      expect(body).toContain("Jordan");
    });
  });

  describe("invoiceDeliveryResend", () => {
    it("confirms delivery in subject", () => {
      const { subject } = invoiceDeliveryResend(baseVars);
      expect(subject.toLowerCase()).toContain("arrived");
    });

    it("includes invoice amount", () => {
      const { body } = invoiceDeliveryResend(baseVars);
      expect(body).toContain("$3,360.00");
    });
  });
});
