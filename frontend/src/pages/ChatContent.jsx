
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bot,
  Check,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MessageCircle,
  Plus,
  Send,
  ShoppingCart,
  Sparkles,
  User,
  Utensils,
  XCircle,
  MapPin,
  Star,
  Receipt,
  PackageCheck,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

import api from "../api/axios";
import { useCart } from "../context/CartContext";
import "./Chat.css";

const formatPrice = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (date) => {
  if (!date) return "";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatStatus = (status) => {
  if (!status) return "Not available";

  return String(status)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
};

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong. Please try again.";

const getRestaurantId = (restaurant) => {
  if (!restaurant || typeof restaurant !== "object") return null;

  return restaurant._id || restaurant.externalId || null;
};

const getDishId = (dish) => {
  if (!dish || typeof dish !== "object") return null;

  return dish._id || dish.externalId || null;
};

const getApprovalRequirements = (preview) => {
  const budget = preview?.budget || {};

  return {
    budget:
      preview?.requiresBudgetApproval === true ||
      budget.requiresApproval === true ||
      (budget.exceedsBudget === true &&
        preview?.requiresBudgetApproval !== false),

    highValue:
      preview?.requiresHighValueApproval === true ||
      Number(preview?.totalAmount || 0) >
        Number(preview?.highValueThreshold || 2000),
  };
};

export default function Chat() {
  const navigate = useNavigate();

  const { totalItems, addItem } = useCart();

  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [conversation, setConversation] = useState(null);

  const [message, setMessage] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [approvingBudget, setApprovingBudget] = useState(false);
  const [approvingHighValue, setApprovingHighValue] = useState(false);
  const [addingDishId, setAddingDishId] = useState(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const messages = conversation?.messages || [];
  const pendingAction = conversation?.pendingAction;

  const awaitingConfirmation =
    pendingAction?.type === "place_order" &&
    pendingAction?.status === "awaiting_confirmation";

  const isOrderProcessing =
    pendingAction?.type === "place_order" &&
    pendingAction?.status === "processing";

  const isExpired =
    awaitingConfirmation &&
    pendingAction?.expiresAt &&
    new Date(pendingAction.expiresAt).getTime() <= Date.now();

  const preview = pendingAction?.preview;
  const receipt = pendingAction?.receipt;

  const approvalRequirements = getApprovalRequirements(preview);

  const budgetApproved = preview?.budgetApproved === true;
  const highValueApproved = preview?.highValueApproved === true;

  const budgetApprovalComplete =
    !approvalRequirements.budget || budgetApproved;

  const highValueApprovalComplete =
    !approvalRequirements.highValue || highValueApproved;

  const allRequiredApprovalsComplete =
    budgetApprovalComplete && highValueApprovalComplete;

  const canConfirmOrder =
    awaitingConfirmation &&
    !isExpired &&
    allRequiredApprovalsComplete &&
    !confirming &&
    !approvingBudget &&
    !approvingHighValue;

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, sending]);

  const loadConversations = async () => {
    setLoadingHistory(true);

    try {
      const response = await api.get("/ai/conversations", {
        params: {
          page: 1,
          limit: 50,
        },
      });

      setConversations(response.data.conversations || []);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoadingHistory(false);
    }
  };

  const refreshConversation = async (id = conversationId) => {
    if (!id) return null;

    const response = await api.get(
      `/ai/conversations/${encodeURIComponent(id)}`,
    );

    const updatedConversation = response.data.conversation;

    setConversation(updatedConversation);
    setConversationId(updatedConversation._id);

    return updatedConversation;
  };

  const startNewConversation = () => {
    if (
      sending ||
      confirming ||
      approvingBudget ||
      approvingHighValue
    ) {
      return;
    }

    setConversationId(null);
    setConversation(null);
    setMessage("");
    setError("");
    setNotice("");

    textareaRef.current?.focus();
  };

  const openConversation = async (id) => {
    if (
      sending ||
      confirming ||
      approvingBudget ||
      approvingHighValue
    ) {
      return;
    }

    setLoadingConversation(true);
    setError("");
    setNotice("");

    try {
      const response = await api.get(
        `/ai/conversations/${encodeURIComponent(id)}`,
      );

      setConversation(response.data.conversation);
      setConversationId(response.data.conversation._id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoadingConversation(false);
    }
  };

  const sendMessage = async (event) => {
    event?.preventDefault();

    const customerMessage = message.trim();

    if (
      !customerMessage ||
      sending ||
      confirming ||
      approvingBudget ||
      approvingHighValue
    ) {
      return;
    }

    if (awaitingConfirmation && !isExpired) {
      setError(
        "Please complete the pending order confirmation or allow the preview to expire before sending another message.",
      );
      return;
    }

    const previousMessages = conversation?.messages || [];

    const optimisticMessage = {
      role: "user",
      content: customerMessage,
      createdAt: new Date().toISOString(),
    };

    setConversation((current) => ({
      ...(current || {}),
      messages: [...(current?.messages || []), optimisticMessage],
    }));

    setMessage("");
    setSending(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post("/ai/chat", {
        message: customerMessage,
        ...(conversationId ? { conversationId } : {}),
      });

      const updatedConversation = response.data.conversation;

      setConversation(updatedConversation);
      setConversationId(updatedConversation._id);

      await loadConversations();
    } catch (requestError) {
      setConversation((current) => ({
        ...(current || {}),
        messages: previousMessages,
      }));

      setError(getErrorMessage(requestError));
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const approveBudget = async () => {
    if (
      !conversationId ||
      !awaitingConfirmation ||
      isExpired ||
      !approvalRequirements.budget ||
      budgetApproved ||
      approvingBudget ||
      confirming
    ) {
      return;
    }

    setApprovingBudget(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post(
        `/ai/conversations/${encodeURIComponent(conversationId)}/approve-budget`,
      );

      setNotice(
        response.data.message ||
          response.data.data?.message ||
          "Budget approval recorded.",
      );

      try {
        await refreshConversation(conversationId);
      } catch {
        setConversation((current) => {
          if (!current?.pendingAction?.preview) return current;

          return {
            ...current,
            pendingAction: {
              ...current.pendingAction,
              preview: {
                ...current.pendingAction.preview,
                budgetApproved: true,
              },
            },
          };
        });
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setApprovingBudget(false);
    }
  };

  const approveHighValue = async () => {
    if (
      !conversationId ||
      !awaitingConfirmation ||
      isExpired ||
      !approvalRequirements.highValue ||
      highValueApproved ||
      approvingHighValue ||
      confirming
    ) {
      return;
    }

    setApprovingHighValue(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post(
        `/ai/conversations/${encodeURIComponent(conversationId)}/approve-high-value`,
      );

      setNotice(
        response.data.message ||
          response.data.data?.message ||
          "High-value order approval recorded.",
      );

      try {
        await refreshConversation(conversationId);
      } catch {
        setConversation((current) => {
          if (!current?.pendingAction?.preview) return current;

          return {
            ...current,
            pendingAction: {
              ...current.pendingAction,
              preview: {
                ...current.pendingAction.preview,
                highValueApproved: true,
              },
            },
          };
        });
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setApprovingHighValue(false);
    }
  };

  const confirmOrder = async () => {
    if (!canConfirmOrder || !conversationId) return;

    const confirmedByCustomer = window.confirm(
      "Are you sure you want to place this order?",
    );

    if (!confirmedByCustomer) return;

    setConfirming(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post(
        `/ai/conversations/${encodeURIComponent(conversationId)}/confirm-order`,
      );

      const orderData =
        response.data.data ||
        response.data.receipt ||
        response.data.order ||
        null;

      const returnedReceipt =
        orderData?.receipt ||
        orderData?.order ||
        orderData ||
        null;

      setNotice(
        response.data.message || "Order placed successfully.",
      );

      try {
        await refreshConversation(conversationId);
      } catch {
        setConversation((current) => ({
          ...current,
          pendingAction: current?.pendingAction
            ? {
                ...current.pendingAction,
                status: "completed",
                receipt:
                  returnedReceipt ||
                  current.pendingAction.receipt ||
                  null,
              }
            : {
                type: "place_order",
                status: "completed",
                receipt: returnedReceipt,
              },
        }));
      }

      await loadConversations();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setConfirming(false);
    }
  };

  const resolveRestaurant = async (restaurantReference) => {
    if (
      restaurantReference &&
      typeof restaurantReference === "object" &&
      restaurantReference._id
    ) {
      return restaurantReference;
    }

    const restaurantId =
      typeof restaurantReference === "string"
        ? restaurantReference
        : getRestaurantId(restaurantReference);

    if (!restaurantId) {
      throw new Error("Restaurant information is unavailable for this dish.");
    }

    const response = await api.get(
      `/restaurants/${encodeURIComponent(restaurantId)}`,
    );

    const restaurant = response.data.data;

    if (!restaurant?._id) {
      throw new Error("Could not retrieve the restaurant details.");
    }

    return restaurant;
  };

  const resolveDish = async (dish, restaurant) => {
    if (dish?._id && dish.externalId && restaurant?._id) {
      return dish;
    }

    const dishReference = getDishId(dish);

    if (!dishReference) {
      throw new Error("Dish information is unavailable.");
    }

    const restaurantReference =
      dish.restaurant || dish.restaurantId || restaurant;

    const restaurantId =
      typeof restaurantReference === "object"
        ? getRestaurantId(restaurantReference)
        : restaurantReference;

    if (!restaurantId) {
      throw new Error("Restaurant information is unavailable for this dish.");
    }

    const response = await api.get(
      `/restaurants/${encodeURIComponent(restaurantId)}/menu`,
      {
        params: {
          page: 1,
          limit: 100,
        },
      },
    );

    const availableDishes = response.data.data || [];

    const actualDish = availableDishes.find(
      (item) =>
        String(item._id) === String(dish._id) ||
        String(item.externalId) ===
          String(dish.externalId || dishReference),
    );

    if (!actualDish?._id) {
      throw new Error(
        "This dish is currently unavailable. Please open the restaurant menu to check.",
      );
    }

    return actualDish;
  };

  const handleAddToCart = async (dish) => {
    const dishReference = getDishId(dish);

    if (!dishReference || addingDishId) return;

    setAddingDishId(String(dishReference));
    setError("");
    setNotice("");

    try {
      const restaurantReference = dish.restaurant || dish.restaurantId;

      const restaurant = await resolveRestaurant(restaurantReference);
      const actualDish = await resolveDish(dish, restaurant);

      const success = await addItem(actualDish, restaurant);

      if (!success) {
        setNotice(
          "You already have items from another restaurant in your cart. Please clear your current cart before adding items from this restaurant.",
        );
        return;
      }

      setNotice(`${actualDish.name} added to your cart.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setAddingDishId(null);
    }
  };

  const openRestaurant = (restaurant) => {
    const restaurantId = getRestaurantId(restaurant);

    if (!restaurantId) {
      setError("Restaurant information is unavailable.");
      return;
    }

    navigate(`/restaurants/${encodeURIComponent(restaurantId)}`);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="chat-page">
      <aside className="chat-history">
        <div className="chat-history-header">
          <div>
            <span className="chat-eyebrow">YOUR ASSISTANT</span>
            <h2>Conversations</h2>
          </div>

          <button
            type="button"
            className="chat-new-button"
            onClick={startNewConversation}
            disabled={
              sending ||
              confirming ||
              approvingBudget ||
              approvingHighValue
            }
            aria-label="New conversation"
            title="New conversation"
          >
            <Plus size={19} />
          </button>
        </div>

        <button
          type="button"
          className={`chat-history-new ${
            !conversationId ? "chat-history-new-active" : ""
          }`}
          onClick={startNewConversation}
          disabled={
            sending ||
            confirming ||
            approvingBudget ||
            approvingHighValue
          }
        >
          <Plus size={17} />
          <span>New conversation</span>
        </button>

        <div className="chat-history-list">
          {loadingHistory ? (
            <div className="chat-history-loading">
              <LoaderCircle size={18} className="chat-spinner" />
              Loading conversations...
            </div>
          ) : conversations.length === 0 ? (
            <div className="chat-history-empty">
              <MessageCircle size={22} />
              <p>No conversations yet.</p>
              <span>Start chatting with Genie.</span>
            </div>
          ) : (
            conversations.map((item) => (
              <button
                type="button"
                key={item._id}
                className={`chat-history-item ${
                  conversationId === item._id
                    ? "chat-history-item-active"
                    : ""
                }`}
                onClick={() => openConversation(item._id)}
                disabled={
                  sending ||
                  confirming ||
                  approvingBudget ||
                  approvingHighValue
                }
              >
                <MessageCircle size={17} />

                <span className="chat-history-item-copy">
                  <strong>{item.title || "New conversation"}</strong>

                  <small>
                    {item.lastMessage?.content ||
                      formatDate(item.updatedAt)}
                  </small>
                </span>
              </button>
            ))
          )}
        </div>

        <button
          type="button"
          className="chat-history-cart"
          onClick={() => navigate("/cart")}
        >
          <ShoppingCart size={18} />
          <span>View my cart</span>
          {totalItems > 0 && <strong>{totalItems}</strong>}
        </button>
      </aside>

      <section className="chat-main">
        <header className="chat-header">
          <div className="chat-header-avatar">
            <Bot size={23} />
            <span />
          </div>

          <div className="chat-header-copy">
            <h1>Twiggy Genie</h1>
            <p>
              <span className="chat-online-dot" />
              Your AI food assistant
            </p>
          </div>

          <div className="chat-header-label">
            <Sparkles size={15} />
            AI ASSISTANT
          </div>
        </header>

        <div className="chat-message-area">
          {loadingConversation ? (
            <div className="chat-center-state">
              <LoaderCircle size={27} className="chat-spinner" />
              <p>Loading conversation...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="chat-welcome">
              <div className="chat-welcome-icon">
                <Sparkles size={30} />
              </div>

              <span className="chat-eyebrow">WELCOME TO TWIGGY GENIE</span>

              <h2>What are you craving today?</h2>

              <p>
                Tell me what you feel like eating. I can help you discover
                restaurants, explore menus and prepare your order.
              </p>

              <div className="chat-suggestions">
                {[
                  "Find vegetarian restaurants near me",
                  "Show me popular dishes",
                  "Find something under ₹200",
                  "I want to order dinner",
                ].map((suggestion) => (
                  <button
                    type="button"
                    key={suggestion}
                    onClick={() => setMessage(suggestion)}
                    disabled={sending}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="chat-messages">
              {messages.map((item, index) => {
                const isUser = item.role === "user";

                const recommendations = item.recommendations || {};

                const recommendedRestaurants =
                  recommendations.restaurants || [];

                const recommendedDishes = recommendations.dishes || [];

                return (
                  <div
                    className={`chat-message ${
                      isUser
                        ? "chat-message-user"
                        : "chat-message-assistant"
                    }`}
                    key={`${conversationId}-${index}`}
                  >
                    <div className="chat-message-avatar">
                      {isUser ? <User size={17} /> : <Bot size={18} />}
                    </div>

                    <div className="chat-message-content">
                      <span className="chat-message-author">
                        {isUser ? "You" : "Twiggy Genie"}
                      </span>

                      <div className="chat-message-bubble">
                        {item.content}
                      </div>

                      {!isUser && (
                        <>
                          {recommendedRestaurants.length > 0 && (
                            <div className="chat-recommendations">
                              <div className="chat-recommendations-heading">
                                <MapPin size={17} />
                                <h3>Recommended restaurants</h3>
                              </div>

                              <div className="chat-recommendation-grid">
                                {recommendedRestaurants.map(
                                  (restaurant, restaurantIndex) => (
                                    <article
                                      className="chat-recommendation-card"
                                      key={
                                        restaurant._id ||
                                        restaurant.externalId ||
                                        restaurantIndex
                                      }
                                    >
                                      {restaurant.image && (
                                        <img
                                          src={restaurant.image}
                                          alt={
                                            restaurant.name || "Restaurant"
                                          }
                                          className="chat-recommendation-image"
                                          loading="lazy"
                                        />
                                      )}

                                      <div className="chat-recommendation-body">
                                        <h4>
                                          {restaurant.name || "Restaurant"}
                                        </h4>

                                        {restaurant.cuisine?.length > 0 && (
                                          <p>
                                            {Array.isArray(restaurant.cuisine)
                                              ? restaurant.cuisine.join(", ")
                                              : restaurant.cuisine}
                                          </p>
                                        )}

                                        <div className="chat-recommendation-meta">
                                          {restaurant.rating != null && (
                                            <span>
                                              <Star size={14} />
                                              {Number(
                                                restaurant.rating,
                                              ).toFixed(1)}
                                            </span>
                                          )}

                                          {restaurant.address?.city && (
                                            <span>
                                              <MapPin size={14} />
                                              {restaurant.address.city}
                                            </span>
                                          )}

                                          {restaurant.deliveryTime?.min !=
                                            null && (
                                            <span>
                                              {restaurant.deliveryTime.min}–
                                              {restaurant.deliveryTime.max ||
                                                restaurant.deliveryTime.min}{" "}
                                              min
                                            </span>
                                          )}
                                        </div>

                                        <button
                                          type="button"
                                          className="chat-recommendation-button"
                                          onClick={() =>
                                            openRestaurant(restaurant)
                                          }
                                        >
                                          View menu
                                        </button>
                                      </div>
                                    </article>
                                  ),
                                )}
                              </div>
                            </div>
                          )}

                          {recommendedDishes.length > 0 && (
                            <div className="chat-recommendations">
                              <div className="chat-recommendations-heading">
                                <Utensils size={17} />
                                <h3>Recommended dishes</h3>
                              </div>

                              <div className="chat-recommendation-grid">
                                {recommendedDishes.map((dish, dishIndex) => (
                                  <article
                                    className="chat-recommendation-card"
                                    key={
                                      dish._id ||
                                      dish.externalId ||
                                      dishIndex
                                    }
                                  >
                                    {dish.image && (
                                      <img
                                        src={dish.image}
                                        alt={dish.name || "Dish"}
                                        className="chat-recommendation-image"
                                        loading="lazy"
                                      />
                                    )}

                                    <div className="chat-recommendation-body">
                                      <h4>
                                        {dish.name || "Recommended dish"}
                                      </h4>

                                      {dish.description && (
                                        <p>{dish.description}</p>
                                      )}

                                      <div className="chat-recommendation-meta">
                                        {dish.price != null && (
                                          <strong>
                                            {formatPrice(dish.price)}
                                          </strong>
                                        )}

                                        {dish.rating != null && (
                                          <span>
                                            <Star size={14} />
                                            {Number(dish.rating).toFixed(1)}
                                          </span>
                                        )}

                                        {dish.vegType && (
                                          <span>
                                            {dish.vegType === "veg"
                                              ? "Vegetarian"
                                              : "Non-vegetarian"}
                                          </span>
                                        )}
                                      </div>

                                      {dish.restaurant?.name && (
                                        <p className="chat-dish-restaurant">
                                          {dish.restaurant.name}
                                        </p>
                                      )}

                                      <button
                                        type="button"
                                        className="chat-recommendation-button"
                                        onClick={() => handleAddToCart(dish)}
                                        disabled={
                                          addingDishId !== null ||
                                          dish.isAvailable === false
                                        }
                                      >
                                        {addingDishId ===
                                        String(getDishId(dish)) ? (
                                          <>
                                            <LoaderCircle
                                              size={16}
                                              className="chat-spinner"
                                            />
                                            Adding...
                                          </>
                                        ) : dish.isAvailable === false ? (
                                          "Unavailable"
                                        ) : (
                                          <>
                                            <ShoppingCart size={16} />
                                            Add to cart
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </article>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="chat-message chat-message-assistant">
                  <div className="chat-message-avatar">
                    <Bot size={18} />
                  </div>

                  <div className="chat-message-content">
                    <span className="chat-message-author">
                      Twiggy Genie
                    </span>

                    <div className="chat-typing">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}

          {error && (
            <div className="chat-alert chat-alert-error" role="alert">
              <XCircle size={17} />
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                <XCircle size={16} />
              </button>
            </div>
          )}

          {notice && (
            <div className="chat-alert chat-alert-success" role="status">
              <CheckCircle2 size={17} />
              <span>{notice}</span>
            </div>
          )}

          {preview && (
            <div className="chat-order-preview">
              {pendingAction.status === "completed" ? (
                <div className="chat-order-receipt">
                  <div className="chat-receipt-success-icon">
                    <PackageCheck size={30} />
                  </div>

                  <span className="chat-eyebrow">ORDER CONFIRMED</span>
                  <h3 className="chat-receipt-heading">
                    Your order has been placed!
                  </h3>

                  <p className="chat-receipt-description">
                    Thank you for ordering with Twiggy Genie. Your order
                    confirmation details are below.
                  </p>

                  {receipt ? (
                    <>
                      <div className="chat-receipt-number">
                        <span>
                          <Receipt size={16} />
                          Order number
                        </span>
                        <strong>
                          {receipt.orderNumber || receipt._id || "Confirmed"}
                        </strong>
                      </div>

                      <div className="chat-receipt-details">
                        <div>
                          <span>Order status</span>
                          <strong>{formatStatus(receipt.status)}</strong>
                        </div>

                        <div>
                          <span>Payment status</span>
                          <strong>
                            {formatStatus(receipt.paymentStatus)}
                          </strong>
                        </div>

                        <div>
                          <span>Subtotal</span>
                          <strong>{formatPrice(receipt.subtotal)}</strong>
                        </div>

                        <div>
                          <span>Delivery fee</span>
                          <strong>{formatPrice(receipt.deliveryFee)}</strong>
                        </div>

                        <div className="chat-receipt-total">
                          <span>Total amount</span>
                          <strong>{formatPrice(receipt.totalAmount)}</strong>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="chat-receipt-unavailable">
                      Your order was successfully placed, but the receipt
                      details could not be loaded. Please check your order
                      history.
                    </div>
                  )}

                  <button
                    type="button"
                    className="chat-receipt-view-button"
                    onClick={() => navigate("/orders")}
                  >
                    <ShoppingCart size={17} />
                    View My Orders
                  </button>
                </div>
              ) : (
                <>
                  <div className="chat-order-preview-header">
                    <div className="chat-order-preview-icon">
                      <ShoppingCart size={20} />
                    </div>

                    <div>
                      <span className="chat-eyebrow">ORDER SUMMARY</span>
                      <h3>Review your order</h3>
                    </div>
                  </div>

                  <div className="chat-order-restaurant">
                    <strong>
                      {preview.restaurant?.name || "Selected restaurant"}
                    </strong>
                    {preview.restaurant?.city && (
                      <span>{preview.restaurant.city}</span>
                    )}
                  </div>

                  <div className="chat-order-items">
                    {(preview.items || []).map((item, index) => (
                      <div
                        className="chat-order-item"
                        key={`${item.dishId || item.name}-${index}`}
                      >
                        <div>
                          <strong>{item.name}</strong>
                          <span>
                            {item.quantity} × {formatPrice(item.unitPrice)}
                          </span>
                        </div>

                        <strong>{formatPrice(item.lineTotal)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="chat-order-totals">
                    <div>
                      <span>Subtotal</span>
                      <strong>{formatPrice(preview.subtotal)}</strong>
                    </div>

                    <div>
                      <span>Delivery fee</span>
                      <strong>{formatPrice(preview.deliveryFee)}</strong>
                    </div>

                    <div className="chat-order-grand-total">
                      <span>Total amount</span>
                      <strong>{formatPrice(preview.totalAmount)}</strong>
                    </div>
                  </div>

                  {preview.budget && (
                    <div className="chat-order-budget">
                      <div>
                        <span>Your profile budget</span>
                        <strong>
                          {formatPrice(preview.budget.profileBudget)}
                        </strong>
                      </div>

                      {preview.budget.exceedsBudget && (
                        <p>
                          This order exceeds your saved budget by{" "}
                          {formatPrice(
                            Math.max(
                              0,
                              Number(preview.budget.orderTotal || preview.totalAmount || 0) -
                                Number(preview.budget.profileBudget || 0),
                            ),
                          )}
                          .
                        </p>
                      )}
                    </div>
                  )}

                  <div className="chat-order-address">
                    <strong>Delivery address</strong>
                    <p>
                      {[
                        preview.deliveryAddress?.line1,
                        preview.deliveryAddress?.line2,
                        preview.deliveryAddress?.city,
                        preview.deliveryAddress?.state,
                        preview.deliveryAddress?.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    <span>
                      Phone:{" "}
                      {preview.deliveryAddress?.phone || "Not available"}
                    </span>
                  </div>

                  <div className="chat-order-payment">
                    <span>Payment method</span>
                    <strong>
                      {preview.paymentMethod === "cash"
                        ? "Cash on delivery"
                        : "Online payment"}
                    </strong>
                  </div>

                  {awaitingConfirmation && !isExpired && (
                    <div className="chat-order-confirmation">
                      <p>
                        Review the order details and complete any required
                        approvals. Your order will not be placed until you
                        confirm it.
                      </p>

                      {approvalRequirements.budget && (
                        <div
                          className={`chat-approval-card ${
                            budgetApproved
                              ? "chat-approval-complete"
                              : ""
                          }`}
                        >
                          <div className="chat-approval-icon">
                            {budgetApproved ? (
                              <CheckCircle2 size={20} />
                            ) : (
                              <AlertTriangle size={20} />
                            )}
                          </div>

                          <div className="chat-approval-copy">
                            <strong>
                              {budgetApproved
                                ? "Budget approval completed"
                                : "Budget approval required"}
                            </strong>

                            <p>
                              The order total is above your saved profile
                              budget. Approve this specific amount to continue.
                            </p>

                            <small>
                              Order total: {formatPrice(preview.totalAmount)}
                            </small>
                          </div>

                          {budgetApproved ? (
                            <span className="chat-approval-status">
                              <Check size={15} />
                              Approved
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="chat-approval-button"
                              onClick={approveBudget}
                              disabled={
                                approvingBudget ||
                                approvingHighValue ||
                                confirming
                              }
                            >
                              {approvingBudget ? (
                                <>
                                  <LoaderCircle
                                    size={15}
                                    className="chat-spinner"
                                  />
                                  Approving...
                                </>
                              ) : (
                                "Approve budget"
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      {approvalRequirements.highValue && (
                        <div
                          className={`chat-approval-card ${
                            highValueApproved
                              ? "chat-approval-complete"
                              : ""
                          }`}
                        >
                          <div className="chat-approval-icon">
                            {highValueApproved ? (
                              <CheckCircle2 size={20} />
                            ) : (
                              <ShieldCheck size={20} />
                            )}
                          </div>

                          <div className="chat-approval-copy">
                            <strong>
                              {highValueApproved
                                ? "High-value approval completed"
                                : "High-value order approval required"}
                            </strong>

                            <p>
                              Orders above{" "}
                              {formatPrice(
                                preview.highValueThreshold || 2000,
                              )}{" "}
                              require your separate approval.
                            </p>

                            <small>
                              Order total: {formatPrice(preview.totalAmount)}
                            </small>
                          </div>

                          {highValueApproved ? (
                            <span className="chat-approval-status">
                              <Check size={15} />
                              Approved
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="chat-approval-button"
                              onClick={approveHighValue}
                              disabled={
                                approvingHighValue ||
                                approvingBudget ||
                                confirming
                              }
                            >
                              {approvingHighValue ? (
                                <>
                                  <LoaderCircle
                                    size={15}
                                    className="chat-spinner"
                                  />
                                  Approving...
                                </>
                              ) : (
                                "Approve order"
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      <div className="chat-approval-progress">
                        <span>
                          {allRequiredApprovalsComplete
                            ? "All required approvals are complete."
                            : "Complete the required approvals before placing your order."}
                        </span>

                        <span>
                          {(budgetApprovalComplete ? 1 : 0) +
                            (highValueApprovalComplete ? 1 : 0)}{" "}
                          /{" "}
                          {(approvalRequirements.budget ? 1 : 0) +
                            (approvalRequirements.highValue ? 1 : 0)}{" "}
                          approvals
                        </span>
                      </div>

                      <button
                        type="button"
                        className="chat-confirm-button"
                        onClick={confirmOrder}
                        disabled={!canConfirmOrder}
                      >
                        {confirming ? (
                          <>
                            <LoaderCircle
                              size={17}
                              className="chat-spinner"
                            />
                            Placing order...
                          </>
                        ) : !allRequiredApprovalsComplete ? (
                          <>
                            <ShieldCheck size={17} />
                            Complete approvals to continue
                          </>
                        ) : (
                          <>
                            <Check size={17} />
                            Confirm and place order
                          </>
                        )}
                      </button>

                      <span className="chat-order-expiry">
                        <Clock3 size={14} />
                        Preview expires {formatDate(pendingAction.expiresAt)}
                      </span>
                    </div>
                  )}

                  {isExpired && (
                    <div className="chat-order-status chat-order-status-expired">
                      This order preview has expired. Ask Genie to prepare your
                      order again.
                    </div>
                  )}

                  {isOrderProcessing && (
                    <div className="chat-order-status">
                      <LoaderCircle size={16} className="chat-spinner" />
                      Order confirmation is being processed. Check your order
                      history before trying again.
                    </div>
                  )}

                  {pendingAction.status === "expired" && (
                    <div className="chat-order-status chat-order-status-expired">
                      This order preview has expired.
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <form className="chat-composer" onSubmit={sendMessage}>
          <div className="chat-composer-box">
            <textarea
              ref={textareaRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask Genie what you would like to eat..."
              rows={1}
              maxLength={5000}
              disabled={
                sending ||
                confirming ||
                approvingBudget ||
                approvingHighValue ||
                isOrderProcessing ||
                (awaitingConfirmation && !isExpired)
              }
            />

            <button
              type="submit"
              disabled={
                !message.trim() ||
                sending ||
                confirming ||
                approvingBudget ||
                approvingHighValue ||
                isOrderProcessing ||
                (awaitingConfirmation && !isExpired)
              }
              aria-label="Send message"
              title="Send message"
            >
              {sending ? (
                <LoaderCircle size={19} className="chat-spinner" />
              ) : (
                <Send size={19} />
              )}
            </button>
          </div>

          <div className="chat-composer-footer">
            <span>
              <Sparkles size={13} />
              AI responses may occasionally be inaccurate.
            </span>

            <span>{message.length}/5000</span>
          </div>
        </form>
      </section>
    </div>
  );
}
