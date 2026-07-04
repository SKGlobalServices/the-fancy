import { describe, it, expect } from "vitest";
import { productSchema } from "../index";

// ── Helpers ──────────────────────────────────────────────────

function validProduct() {
  return {
    name: "Shampoo Profesional",
    unit: "ml" as const,
    unitPrice: 25.5,
    category: "other" as const,
  };
}

// ── productSchema ────────────────────────────────────────────

describe("productSchema", () => {
  describe("valid data", () => {
    it("accepts a complete valid product", () => {
      const result = productSchema.safeParse(validProduct());
      expect(result.success).toBe(true);
    });

    it("accepts product with isActive explicitly set", () => {
      const result = productSchema.safeParse({
        ...validProduct(),
        isActive: false,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.isActive).toBe(false);
      }
    });

    it("defaults isActive to true when omitted", () => {
      const result = productSchema.safeParse(validProduct());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.isActive).toBe(true);
      }
    });

    it.each(["spoon", "oz", "ml", "unit"] as const)(
      "accepts unit '%s'",
      (unit) => {
        const result = productSchema.safeParse({ ...validProduct(), unit });
        expect(result.success).toBe(true);
      },
    );

    it.each([
      "dye",
      "bleach",
      "keratin",
      "amino",
      "straightening",
      "other",
    ] as const)("accepts category '%s'", (category) => {
      const result = productSchema.safeParse({ ...validProduct(), category });
      expect(result.success).toBe(true);
    });
  });

  describe("invalid data", () => {
    it("rejects empty name", () => {
      const result = productSchema.safeParse({ ...validProduct(), name: "" });
      expect(result.success).toBe(false);
    });

    it("rejects missing name", () => {
      const { name: _, ...rest } = validProduct();
      const result = productSchema.safeParse(rest);
      expect(result.success).toBe(false);
    });

    it("rejects invalid unit", () => {
      const result = productSchema.safeParse({
        ...validProduct(),
        unit: "liters",
      });
      expect(result.success).toBe(false);
    });

    it("rejects invalid category", () => {
      const result = productSchema.safeParse({
        ...validProduct(),
        category: "invalid",
      });
      expect(result.success).toBe(false);
    });

    it("rejects unitPrice of 0", () => {
      const result = productSchema.safeParse({
        ...validProduct(),
        unitPrice: 0,
      });
      expect(result.success).toBe(false);
    });

    it("rejects negative unitPrice", () => {
      const result = productSchema.safeParse({
        ...validProduct(),
        unitPrice: -10,
      });
      expect(result.success).toBe(false);
    });

    it("rejects missing unitPrice", () => {
      const { unitPrice: _, ...rest } = validProduct();
      const result = productSchema.safeParse(rest);
      expect(result.success).toBe(false);
    });

    it("rejects missing unit", () => {
      const { unit: _, ...rest } = validProduct();
      const result = productSchema.safeParse(rest);
      expect(result.success).toBe(false);
    });

    it("rejects missing category", () => {
      const { category: _, ...rest } = validProduct();
      const result = productSchema.safeParse(rest);
      expect(result.success).toBe(false);
    });
  });
});
