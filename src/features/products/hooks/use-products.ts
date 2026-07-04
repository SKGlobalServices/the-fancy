"use client";

import { useState, useEffect, useCallback } from "react";
import { getFirebaseDb } from "@/shared/lib/firebase";
import {
  listenProducts,
  createProduct,
  updateProduct,
  softDeleteProduct,
} from "../services/product-service";
import type { Product, ProductFormData } from "../types";

export interface UseProductsReturn {
  products: Product[];
  activeProducts: Product[];
  isLoading: boolean;
  error: string | null;
  addProduct: (data: ProductFormData) => Promise<string>;
  editProduct: (id: string, data: Partial<ProductFormData>) => Promise<void>;
  removeProduct: (id: string) => Promise<void>;
}

export function useProducts(userId: string): UseProductsReturn {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubscribe = listenProducts(
      db,
      (data) => {
        setProducts(data);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  const activeProducts = products.filter((p) => p.isActive);

  const addProduct = useCallback(
    async (data: ProductFormData): Promise<string> => {
      const db = getFirebaseDb();
      return createProduct(db, data, userId);
    },
    [userId],
  );

  const editProduct = useCallback(
    async (id: string, data: Partial<ProductFormData>): Promise<void> => {
      const db = getFirebaseDb();
      await updateProduct(db, id, data);
    },
    [],
  );

  const removeProduct = useCallback(
    async (id: string): Promise<void> => {
      const db = getFirebaseDb();
      await softDeleteProduct(db, id);
    },
    [],
  );

  return {
    products,
    activeProducts,
    isLoading,
    error,
    addProduct,
    editProduct,
    removeProduct,
  };
}
