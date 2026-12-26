
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import api from "../api/axios";

const CartContext = createContext(null);

function normalizeCart(cart) {
  const restaurant = cart?.restaurant || null;

  const items = (Array.isArray(cart?.items) ? cart.items : [])
    .map((entry) => {
      const dish = entry.dish || entry;
      const restaurantInfo = dish.restaurant || restaurant;

      const dishId =
        entry.dishId ||
        dish._id ||
        entry._id ||
        null;

      if (!dishId) return null;

      // Backend cartService returns unitPrice, not price.
      const unitPrice = Number(
        entry.unitPrice ??
        entry.price ??
        dish.price ??
        0
      );

      const quantity = Math.max(
        1,
        Number(entry.quantity || 1)
      );

      return {
        dishId: String(dishId),
        externalId: entry.externalId || dish.externalId || "",
        name: entry.name || dish.name || "Dish",
        price: Number.isFinite(unitPrice) ? unitPrice : 0,
        image: entry.image || dish.image || "",
        vegType: entry.vegType || dish.vegType || "",
        restaurantId: String(
          entry.restaurantId ||
          restaurantInfo?._id ||
          cart?.restaurantId ||
          ""
        ),
        restaurantName:
          entry.restaurantName ||
          restaurantInfo?.name ||
          cart?.restaurantName ||
          "",
        quantity,
      };
    })
    .filter(Boolean);

  return items;
}

function getErrorMessage(error) {
  return (
    error.response?.data?.message ||
    error.message ||
    "Unable to update your cart. Please try again."
  );
}

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [cartNotice, setCartNotice] = useState("");
  const [loadingCart, setLoadingCart] = useState(true);

  const loadCart = async () => {
    try {
      const response = await api.get("/cart");

      setItems(normalizeCart(response.data?.data));
      setCartNotice("");

      return true;
    } catch (error) {
      setCartNotice(getErrorMessage(error));
      return false;
    } finally {
      setLoadingCart(false);
    }
  };

  useEffect(() => {
    loadCart();
  }, []);

  const addItem = async (dish, restaurant) => {
    if (!dish?._id || !restaurant?._id) {
      setCartNotice("Dish or restaurant information is unavailable.");
      return false;
    }

    setCartNotice("");

    try {
      const response = await api.post("/cart/items", {
        dishId: dish._id,
        quantity: 1,
      });

      setItems(normalizeCart(response.data?.data));

      return true;
    } catch (error) {
      setCartNotice(getErrorMessage(error));
      return false;
    }
  };

  const updateQuantity = async (dishId, quantity) => {
    setCartNotice("");

    try {
      if (Number(quantity) <= 0) {
        const response = await api.delete(
          `/cart/items/${encodeURIComponent(dishId)}`
        );

        setItems(normalizeCart(response.data?.data));
        return true;
      }

      const response = await api.patch(
        `/cart/items/${encodeURIComponent(dishId)}`,
        { quantity: Number(quantity) }
      );

      setItems(normalizeCart(response.data?.data));

      return true;
    } catch (error) {
      setCartNotice(getErrorMessage(error));
      await loadCart();

      return false;
    }
  };

  const removeItem = async (dishId) => {
    setCartNotice("");

    try {
      const response = await api.delete(
        `/cart/items/${encodeURIComponent(dishId)}`
      );

      setItems(normalizeCart(response.data?.data));

      return true;
    } catch (error) {
      setCartNotice(getErrorMessage(error));
      await loadCart();

      return false;
    }
  };

  const clearCart = async () => {
    setCartNotice("");

    try {
      const response = await api.delete("/cart");

      setItems(normalizeCart(response.data?.data));

      return true;
    } catch (error) {
      setCartNotice(getErrorMessage(error));
      await loadCart();

      return false;
    }
  };

  const totalItems = useMemo(
    () => items.reduce(
      (total, item) => total + item.quantity,
      0
    ),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce(
      (total, item) => total + item.price * item.quantity,
      0
    ),
    [items]
  );

  const value = {
    items,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    loadCart,
    loadingCart,
    totalItems,
    subtotal,
    cartNotice,
    setCartNotice,
  };

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }

  return context;
}
