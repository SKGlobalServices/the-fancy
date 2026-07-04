import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Firestore, DocumentData } from "firebase/firestore";

// ── Mocks (vi.hoisted to handle vitest hoisting) ─────────────

const {
  mockAddDoc,
  mockUpdateDoc,
  mockGetDoc,
  mockOnSnapshot,
  mockOrderBy,
  mockQuery,
  mockTimestampNow,
} = vi.hoisted(() => ({
  mockAddDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
  mockGetDoc: vi.fn(),
  mockOnSnapshot: vi.fn(),
  mockOrderBy: vi.fn(),
  mockQuery: vi.fn(),
  mockTimestampNow: vi.fn(() => ({
    seconds: 1719000000,
    nanoseconds: 0,
  })),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(() => "products-collection"),
  doc: vi.fn((_db: unknown, _path: string, ...pathSegments: string[]) => ({
    id: pathSegments[0] ?? "mock-doc-id",
  })),
  addDoc: mockAddDoc,
  updateDoc: mockUpdateDoc,
  getDoc: mockGetDoc,
  onSnapshot: mockOnSnapshot,
  orderBy: mockOrderBy,
  query: mockQuery,
  Timestamp: {
    now: mockTimestampNow,
  },
}));

import {
  listenProducts,
  createProduct,
  updateProduct,
  softDeleteProduct,
} from "../product-service";

// ── Helpers ──────────────────────────────────────────────────

function createMockDb(): Firestore {
  return {} as unknown as Firestore;
}

function createValidProductData() {
  return {
    name: "Shampoo Profesional",
    unit: "ml" as const,
    unitPrice: 25.5,
    category: "other" as const,
    isActive: true,
  };
}

// ── Tests ─────────────────────────────────────────────────────

describe("product-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("listenProducts", () => {
    it("subscribes with orderBy name asc", () => {
      const unsubscribe = vi.fn();
      mockOnSnapshot.mockReturnValue(unsubscribe);

      const onData = vi.fn();
      const onError = vi.fn();

      const result = listenProducts(createMockDb(), onData, onError);

      expect(mockOrderBy).toHaveBeenCalledWith("name", "asc");
      expect(mockQuery).toHaveBeenCalled();
      expect(mockOnSnapshot).toHaveBeenCalled();
      expect(result).toBe(unsubscribe);
    });

    it("calls onData with mapped products on snapshot", () => {
      const onData = vi.fn();
      const onError = vi.fn();

      mockOnSnapshot.mockImplementation(
        (
          _query: unknown,
          snapshotCallback: (snap: any) => void,
        ) => {
          snapshotCallback({
            docs: [
              {
                id: "prod-1",
                data: () =>
                  ({
                    name: "Shampoo",
                    unit: "ml",
                    unitPrice: 25.5,
                    category: "other",
                    isActive: true,
                  }) as DocumentData,
              },
              {
                id: "prod-2",
                data: () =>
                  ({
                    name: "Bleach",
                    unit: "spoon",
                    unitPrice: 15,
                    category: "bleach",
                    isActive: false,
                  }) as DocumentData,
              },
            ],
          });
          return vi.fn();
        },
      );

      listenProducts(createMockDb(), onData, onError);

      expect(onData).toHaveBeenCalledTimes(1);
      const products = onData.mock.calls[0][0];
      expect(products).toHaveLength(2);
      expect(products[0].id).toBe("prod-1");
      expect(products[0].name).toBe("Shampoo");
      expect(products[0].isActive).toBe(true);
      expect(products[1].id).toBe("prod-2");
      expect(products[1].name).toBe("Bleach");
      expect(products[1].isActive).toBe(false);
    });

    it("calls onData with empty array when no docs", () => {
      const onData = vi.fn();
      const onError = vi.fn();

      mockOnSnapshot.mockImplementation(
        (
          _query: unknown,
          snapshotCallback: (snap: any) => void,
        ) => {
          snapshotCallback({ docs: [] });
          return vi.fn();
        },
      );

      listenProducts(createMockDb(), onData, onError);
      expect(onData).toHaveBeenCalledWith([]);
    });

    it("calls onError when snapshot errors", () => {
      const onData = vi.fn();
      const onError = vi.fn();
      const testError = new Error("permission-denied");

      mockOnSnapshot.mockImplementation(
        (
          _query: unknown,
          _next: (snap: any) => void,
          errorCallback: (err: Error) => void,
        ) => {
          errorCallback(testError);
          return vi.fn();
        },
      );

      listenProducts(createMockDb(), onData, onError);
      expect(onError).toHaveBeenCalledWith(testError);
    });
  });

  describe("createProduct", () => {
    it("adds a document with form data and audit fields", async () => {
      mockAddDoc.mockResolvedValue({ id: "new-prod-1" });

      const result = await createProduct(
        createMockDb(),
        createValidProductData(),
        "user-abc",
      );

      expect(mockAddDoc).toHaveBeenCalledTimes(1);
      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.name).toBe("Shampoo Profesional");
      expect(docData.unit).toBe("ml");
      expect(docData.unitPrice).toBe(25.5);
      expect(docData.category).toBe("other");
      expect(docData.isActive).toBe(true);
      expect(docData.createdBy).toBe("user-abc");
      expect(docData.createdAt).toBeDefined();
      expect(docData.updatedAt).toBeDefined();
      expect(result).toBe("new-prod-1");
    });

    it("trims product name", async () => {
      mockAddDoc.mockResolvedValue({ id: "prod-2" });

      await createProduct(
        createMockDb(),
        { ...createValidProductData(), name: "  Shampoo  " },
        "user-abc",
      );

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.name).toBe("Shampoo");
    });

    it("propagates Firestore errors", async () => {
      mockAddDoc.mockRejectedValue(new Error("permission-denied"));

      await expect(
        createProduct(createMockDb(), createValidProductData(), "user-abc"),
      ).rejects.toThrow("permission-denied");
    });
  });

  describe("updateProduct", () => {
    it("updates document with partial data and updatedAt", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({}),
      });

      await updateProduct(createMockDb(), "prod-1", { unitPrice: 30 });

      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.unitPrice).toBe(30);
      expect(updateData.updatedAt).toBeDefined();
    });

    it("trims name when updating name", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({}),
      });

      await updateProduct(createMockDb(), "prod-1", { name: "  New Name  " });

      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.name).toBe("New Name");
    });

    it("rejects update when product does not exist", async () => {
      mockGetDoc.mockResolvedValue({
        exists: false,
        data: () => ({}),
      });

      await expect(
        updateProduct(createMockDb(), "prod-nonexistent", {
          unitPrice: 30,
        }),
      ).rejects.toThrow("Producto no encontrado");

      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("propagates errors", async () => {
      mockUpdateDoc.mockRejectedValue(new Error("not-found"));
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({}),
      });

      await expect(
        updateProduct(createMockDb(), "prod-1", { unitPrice: 30 }),
      ).rejects.toThrow("not-found");
    });
  });

  describe("softDeleteProduct", () => {
    it("sets isActive to false with updatedAt", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({}),
      });

      await softDeleteProduct(createMockDb(), "prod-1");

      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.isActive).toBe(false);
      expect(updateData.updatedAt).toBeDefined();
    });

    it("rejects when product does not exist", async () => {
      mockGetDoc.mockResolvedValue({
        exists: false,
        data: () => ({}),
      });

      await expect(
        softDeleteProduct(createMockDb(), "prod-nonexistent"),
      ).rejects.toThrow("Producto no encontrado");

      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("propagates errors", async () => {
      mockUpdateDoc.mockRejectedValue(new Error("not-found"));
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({}),
      });

      await expect(
        softDeleteProduct(createMockDb(), "prod-1"),
      ).rejects.toThrow("not-found");
    });
  });
});
