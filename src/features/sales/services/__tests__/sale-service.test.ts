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
  collection: vi.fn(() => "sales-collection"),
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

// ── Module to test ───────────────────────────────────────────

import {
  listenSales,
  createSale,
  updateSale,
  softDeleteSale,
  restoreSale,
} from "../sale-service";

// ── Helpers ──────────────────────────────────────────────────

function createMockDb(): Firestore {
  return {} as unknown as Firestore;
}

function createValidFormData() {
  return {
    date: { seconds: 1700000000, nanoseconds: 0 } as any,
    clientId: "client-1",
    employeeId: "emp-1",
    serviceAreaId: "area-1",
    serviceTypeId: "type-1",
    paymentMethod: "cash" as const,
    paymentFeePct: 0,
    isCredit: false,
  };
}

function createValidCatalogs() {
  return {
    clientName: "Jane Doe",
    employeeName: "John Smith",
    areaName: "Hair",
    typeName: "Haircut",
    typePrice: 75,
    typeIsMakeup: false,
  };
}

// ── Tests ─────────────────────────────────────────────────────

describe("sale-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("listenSales", () => {
    it("subscribes with orderBy date desc", () => {
      const unsubscribe = vi.fn();
      mockOnSnapshot.mockReturnValue(unsubscribe);

      const onData = vi.fn();
      const onError = vi.fn();

      const result = listenSales(createMockDb(), onData, onError);

      expect(mockOrderBy).toHaveBeenCalledWith("date", "desc");
      expect(mockQuery).toHaveBeenCalled();
      expect(mockOnSnapshot).toHaveBeenCalled();
      expect(result).toBe(unsubscribe);
    });

    it("calls onData with mapped sales on snapshot (non-deleted)", () => {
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
                id: "sale1",
                data: () =>
                  ({
                    clientName: "Jane Doe",
                    amount: 100,
                    deletedAt: null,
                  }) as DocumentData,
              },
              {
                id: "sale2",
                data: () =>
                  ({
                    clientName: "John Smith",
                    amount: 200,
                    deletedAt: null,
                  }) as DocumentData,
              },
            ],
          });
          return vi.fn();
        },
      );

      listenSales(createMockDb(), onData, onError);

      expect(onData).toHaveBeenCalledTimes(1);
      const sales = onData.mock.calls[0][0];
      expect(sales).toHaveLength(2);
      expect(sales[0].id).toBe("sale1");
      expect(sales[0].clientName).toBe("Jane Doe");
    });

    it("filters out deleted sales by default", () => {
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
                id: "sale1",
                data: () =>
                  ({
                    clientName: "Active",
                    deletedAt: null,
                  }) as DocumentData,
              },
              {
                id: "sale2",
                data: () =>
                  ({
                    clientName: "Deleted",
                    deletedAt: { seconds: 1719000000, nanoseconds: 0 },
                  }) as DocumentData,
              },
            ],
          });
          return vi.fn();
        },
      );

      listenSales(createMockDb(), onData, onError);

      const sales = onData.mock.calls[0][0];
      expect(sales).toHaveLength(1);
      expect(sales[0].clientName).toBe("Active");
    });

    it("shows only deleted sales when showDeleted=true", () => {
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
                id: "sale1",
                data: () =>
                  ({
                    clientName: "Active",
                    deletedAt: null,
                  }) as DocumentData,
              },
              {
                id: "sale2",
                data: () =>
                  ({
                    clientName: "Deleted",
                    deletedAt: { seconds: 1719000000, nanoseconds: 0 },
                  }) as DocumentData,
              },
            ],
          });
          return vi.fn();
        },
      );

      listenSales(createMockDb(), onData, onError, true);

      const sales = onData.mock.calls[0][0];
      expect(sales).toHaveLength(1);
      expect(sales[0].clientName).toBe("Deleted");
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

      listenSales(createMockDb(), onData, onError);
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

      listenSales(createMockDb(), onData, onError);
      expect(onError).toHaveBeenCalledWith(testError);
    });
  });

  describe("createSale", () => {
    it("adds a document with form data, derived fields, and audit fields", async () => {
      mockAddDoc.mockResolvedValue({ id: "new-sale-1" });

      const formData = createValidFormData();
      const catalogs = createValidCatalogs();
      const result = await createSale(createMockDb(), formData, "user-abc", catalogs);

      expect(mockAddDoc).toHaveBeenCalledTimes(1);
      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.date).toEqual(formData.date);
      expect(docData.clientId).toBe("client-1");
      expect(docData.clientName).toBe("Jane Doe");
      expect(docData.employeeName).toBe("John Smith");
      expect(docData.serviceAreaName).toBe("Hair");
      expect(docData.serviceTypeName).toBe("Haircut");
      expect(docData.amount).toBe(75);
      expect(docData.paymentFeePct).toBe(0);
      expect(docData.isMakeup).toBe(false);
      expect(docData.createdBy).toBe("user-abc");
      expect(docData.createdAt).toBeDefined();
      expect(docData.updatedAt).toBeDefined();
      expect(docData.deletedAt).toBeNull();
      expect(result).toBe("new-sale-1");
    });

    it("stores paymentFeePct from form data", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-2" });

      const formData = { ...createValidFormData(), paymentFeePct: 4 };
      const catalogs = createValidCatalogs();

      await createSale(createMockDb(), formData, "user-abc", catalogs);

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.paymentFeePct).toBe(4);
    });

    it("sets isMakeup from catalog", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-3" });

      const formData = createValidFormData();
      const catalogs = { ...createValidCatalogs(), typeIsMakeup: true };

      await createSale(createMockDb(), formData, "user-abc", catalogs);

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.isMakeup).toBe(true);
    });

    it("includes observations when provided", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-4" });

      const formData = { ...createValidFormData(), observations: "Special request" };
      const catalogs = createValidCatalogs();

      await createSale(createMockDb(), formData, "user-abc", catalogs);

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.observations).toBe("Special request");
    });

    it("propagates Firestore errors", async () => {
      mockAddDoc.mockRejectedValue(new Error("permission-denied"));

      await expect(
        createSale(createMockDb(), createValidFormData(), "user-abc", createValidCatalogs()),
      ).rejects.toThrow("permission-denied");
    });
  });

  describe("updateSale", () => {
    it("updates document with partial data and updatedAt", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null }),
      });

      await updateSale(createMockDb(), "sale-1", {
        isCredit: true,
      });

      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.isCredit).toBe(true);
      expect(updateData.updatedAt).toBeDefined();
    });

    it("stores paymentFeePct when provided in update", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null }),
      });

      await updateSale(createMockDb(), "sale-1", {
        paymentMethod: "creditCard",
        paymentFeePct: 4,
      });

      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.paymentFeePct).toBe(4);
    });

    it("rejects update when sale is soft-deleted", async () => {
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({
          deletedAt: { seconds: 1719000000, nanoseconds: 0 },
        }),
      });

      await expect(
        updateSale(createMockDb(), "sale-1", { isCredit: true }),
      ).rejects.toThrow("No se puede actualizar una venta eliminada");

      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("rejects update when sale does not exist", async () => {
      mockGetDoc.mockResolvedValue({
        exists: false,
        data: () => ({}),
      });

      await expect(
        updateSale(createMockDb(), "sale-nonexistent", { isCredit: true }),
      ).rejects.toThrow("Venta no encontrada");

      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("propagates errors", async () => {
      mockUpdateDoc.mockRejectedValue(new Error("not-found"));
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null }),
      });

      await expect(
        updateSale(createMockDb(), "sale-1", { isCredit: true }),
      ).rejects.toThrow("not-found");
    });
  });

  describe("softDeleteSale", () => {
    it("sets deletedAt and updatedAt timestamps", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null }),
      });

      await softDeleteSale(createMockDb(), "sale-1");

      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.deletedAt).toBeDefined();
      expect(updateData.updatedAt).toBeDefined();
    });

    it("rejects soft delete when already deleted", async () => {
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({
          deletedAt: { seconds: 1719000000, nanoseconds: 0 },
        }),
      });

      await expect(
        softDeleteSale(createMockDb(), "sale-1"),
      ).rejects.toThrow("La venta ya está eliminada");

      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("rejects soft delete when sale does not exist", async () => {
      mockGetDoc.mockResolvedValue({
        exists: false,
        data: () => ({}),
      });

      await expect(
        softDeleteSale(createMockDb(), "sale-nonexistent"),
      ).rejects.toThrow("Venta no encontrada");

      expect(mockUpdateDoc).not.toHaveBeenCalled();
    });

    it("propagates errors", async () => {
      mockUpdateDoc.mockRejectedValue(new Error("not-found"));
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null }),
      });

      await expect(
        softDeleteSale(createMockDb(), "sale-1"),
      ).rejects.toThrow("not-found");
    });
  });

  describe("restoreSale", () => {
    it("sets deletedAt to null and updates updatedAt", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);

      await restoreSale(createMockDb(), "sale-1");

      expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.deletedAt).toBeNull();
      expect(updateData.updatedAt).toBeDefined();
    });

    it("propagates errors", async () => {
      mockUpdateDoc.mockRejectedValue(new Error("not-found"));

      await expect(
        restoreSale(createMockDb(), "sale-1"),
      ).rejects.toThrow("not-found");
    });
  });

  describe("createSale with products", () => {
    it("includes productLines array in payload", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-with-prods" });

      const formData = {
        ...createValidFormData(),
        productLines: [
          {
            productId: "prod-1",
            productName: "Shampoo",
            unit: "ml" as const,
            quantity: 2,
            unitValue: 25.5,
            totalDiscount: 51,
          },
        ],
      };

      await createSale(createMockDb(), formData, "user-abc", createValidCatalogs());

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.productLines).toHaveLength(1);
      expect(docData.productLines[0].productId).toBe("prod-1");
      expect(docData.productLines[0].productName).toBe("Shampoo");
      expect(docData.productLines[0].unit).toBe("ml");
      expect(docData.productLines[0].quantity).toBe(2);
      expect(docData.productLines[0].unitValue).toBe(25.5);
      expect(docData.productLines[0].totalDiscount).toBe(51);
    });

    it("computes productDiscount as sum of line totals", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-prods" });

      const formData = {
        ...createValidFormData(),
        productLines: [
          { productId: "p1", productName: "A", unit: "ml" as const, quantity: 1, unitValue: 10, totalDiscount: 10 },
          { productId: "p2", productName: "B", unit: "unit" as const, quantity: 2, unitValue: 20, totalDiscount: 40 },
        ],
      };

      await createSale(createMockDb(), formData, "user-abc", createValidCatalogs());

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.productDiscount).toBe(50);
    });

    it("computes commissionBase as amount minus productDiscount", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-prods" });

      const formData = {
        ...createValidFormData(),
        productLines: [
          { productId: "p1", productName: "A", unit: "ml" as const, quantity: 1, unitValue: 25, totalDiscount: 25 },
        ],
      };

      const catalogs = { ...createValidCatalogs(), typePrice: 100 };
      await createSale(createMockDb(), formData, "user-abc", catalogs);

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.productDiscount).toBe(25);
      expect(docData.commissionBase).toBe(75);
      expect(docData.employeeShare).toBe(37.5);
      expect(docData.businessShare).toBe(37.5);
    });

    it("floors commissionBase at 0 when discount exceeds amount", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-prods" });

      const formData = {
        ...createValidFormData(),
        productLines: [
          { productId: "p1", productName: "A", unit: "ml" as const, quantity: 1, unitValue: 200, totalDiscount: 200 },
        ],
      };

      const catalogs = { ...createValidCatalogs(), typePrice: 100 };
      await createSale(createMockDb(), formData, "user-abc", catalogs);

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.commissionBase).toBe(0);
      expect(docData.employeeShare).toBe(0);
      expect(docData.businessShare).toBe(0);
    });

    it("writes empty productLines array and zero derived fields when no products", async () => {
      mockAddDoc.mockResolvedValue({ id: "sale-no-prods" });

      await createSale(createMockDb(), createValidFormData(), "user-abc", createValidCatalogs());

      const docData = mockAddDoc.mock.calls[0][1];
      expect(docData.productLines).toEqual([]);
      expect(docData.productDiscount).toBe(0);
      expect(docData.commissionBase).toBe(75);
      expect(docData.employeeShare).toBe(37.5);
      expect(docData.businessShare).toBe(37.5);
    });
  });

  describe("updateSale with productLines", () => {
    it("re-computes derived fields when productLines are updated", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null, amount: 100 }),
      });

      await updateSale(createMockDb(), "sale-1", {
        productLines: [
          { productId: "p1", productName: "A", unit: "ml" as const, quantity: 1, unitValue: 30, totalDiscount: 30 },
        ],
      });

      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.productLines).toHaveLength(1);
      expect(updateData.productDiscount).toBe(30);
      expect(updateData.commissionBase).toBe(70);
      expect(updateData.employeeShare).toBe(35);
      expect(updateData.businessShare).toBe(35);
    });

    it("does not touch derived fields when productLines not in update", async () => {
      mockUpdateDoc.mockResolvedValue(undefined);
      mockGetDoc.mockResolvedValue({
        exists: true,
        data: () => ({ deletedAt: null }),
      });

      await updateSale(createMockDb(), "sale-1", { isCredit: true });

      const updateData = mockUpdateDoc.mock.calls[0][1];
      expect(updateData.productLines).toBeUndefined();
      expect(updateData.productDiscount).toBeUndefined();
      expect(updateData.commissionBase).toBeUndefined();
    });
  });
});
