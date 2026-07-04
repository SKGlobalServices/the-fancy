import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { act } from "react";

// ── Mocks ────────────────────────────────────────────────────

const {
  mockListenProducts,
  mockCreateProduct,
  mockUpdateProduct,
  mockSoftDelete,
} = vi.hoisted(() => ({
  mockListenProducts: vi.fn(),
  mockCreateProduct: vi.fn(),
  mockUpdateProduct: vi.fn(),
  mockSoftDelete: vi.fn(),
}));

vi.mock("../../services/product-service", () => ({
  listenProducts: mockListenProducts,
  createProduct: mockCreateProduct,
  updateProduct: mockUpdateProduct,
  softDeleteProduct: mockSoftDelete,
}));

const { mockGetFirebaseDb } = vi.hoisted(() => ({
  mockGetFirebaseDb: vi.fn(() => ({})),
}));

vi.mock("@/shared/lib/firebase", () => ({
  getFirebaseDb: mockGetFirebaseDb,
}));

import { useProducts } from "../use-products";

const TEST_USER_ID = "test-user-123";

describe("useProducts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading=true and empty data", () => {
    mockListenProducts.mockImplementation(
      (_db: unknown, _onData: any, _onError: any) => vi.fn(),
    );

    const { result } = renderHook(() => useProducts(TEST_USER_ID));

    expect(result.current.isLoading).toBe(true);
    expect(result.current.products).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("sets data when listener emits", async () => {
    const productData = [
      { id: "p1", name: "Shampoo", unit: "ml", unitPrice: 25, category: "other", isActive: true },
      { id: "p2", name: "Bleach", unit: "spoon", unitPrice: 15, category: "bleach", isActive: false },
    ];

    mockListenProducts.mockImplementation(
      (_db: unknown, onData: (data: any[]) => void, _onError: any) => {
        setTimeout(() => onData(productData as any), 0);
        return vi.fn();
      },
    );

    const { result } = renderHook(() => useProducts(TEST_USER_ID));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.products).toEqual(productData);
    expect(result.current.error).toBeNull();
  });

  it("filters activeProducts correctly", async () => {
    const productData = [
      { id: "p1", name: "Shampoo", unit: "ml", unitPrice: 25, category: "other", isActive: true },
      { id: "p2", name: "Bleach", unit: "spoon", unitPrice: 15, category: "bleach", isActive: false },
      { id: "p3", name: "Conditioner", unit: "ml", unitPrice: 20, category: "other", isActive: true },
    ];

    mockListenProducts.mockImplementation(
      (_db: unknown, onData: (data: any[]) => void, _onError: any) => {
        setTimeout(() => onData(productData as any), 0);
        return vi.fn();
      },
    );

    const { result } = renderHook(() => useProducts(TEST_USER_ID));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.activeProducts).toHaveLength(2);
    expect(result.current.activeProducts[0].id).toBe("p1");
    expect(result.current.activeProducts[1].id).toBe("p3");
  });

  it("sets error when listener errors", async () => {
    mockListenProducts.mockImplementation(
      (_db: unknown, _onData: any, onError: (err: Error) => void) => {
        setTimeout(() => onError(new Error("permission-denied")), 0);
        return vi.fn();
      },
    );

    const { result } = renderHook(() => useProducts(TEST_USER_ID));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe("permission-denied");
  });

  it("cleans up listener on unmount", () => {
    const unsubscribe = vi.fn();
    mockListenProducts.mockImplementation(
      (_db: unknown, _onData: any, _onError: any) => unsubscribe,
    );

    const { unmount } = renderHook(() => useProducts(TEST_USER_ID));
    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  describe("addProduct", () => {
    it("calls createProduct with form data and userId", async () => {
      mockListenProducts.mockImplementation(
        (_db: unknown, _onData: any, _onError: any) => vi.fn(),
      );
      mockCreateProduct.mockResolvedValue("new-prod-123");

      const { result } = renderHook(() => useProducts(TEST_USER_ID));

      const formData = {
        name: "New Product",
        unit: "ml" as const,
        unitPrice: 30,
        category: "other" as const,
        isActive: true,
      };

      const id = await act(async () => result.current.addProduct(formData));

      expect(mockCreateProduct).toHaveBeenCalledWith(
        expect.anything(),
        formData,
        TEST_USER_ID,
      );
      expect(id).toBe("new-prod-123");
    });
  });

  describe("editProduct", () => {
    it("calls updateProduct with id and partial data", async () => {
      mockListenProducts.mockImplementation(
        (_db: unknown, _onData: any, _onError: any) => vi.fn(),
      );
      mockUpdateProduct.mockResolvedValue(undefined);

      const { result } = renderHook(() => useProducts(TEST_USER_ID));

      await act(async () =>
        result.current.editProduct("prod-1", { unitPrice: 35 }),
      );

      expect(mockUpdateProduct).toHaveBeenCalledWith(
        expect.anything(),
        "prod-1",
        { unitPrice: 35 },
      );
    });
  });

  describe("removeProduct", () => {
    it("calls softDeleteProduct with id", async () => {
      mockListenProducts.mockImplementation(
        (_db: unknown, _onData: any, _onError: any) => vi.fn(),
      );
      mockSoftDelete.mockResolvedValue(undefined);

      const { result } = renderHook(() => useProducts(TEST_USER_ID));

      await act(async () => result.current.removeProduct("prod-1"));

      expect(mockSoftDelete).toHaveBeenCalledWith(expect.anything(), "prod-1");
    });
  });
});
