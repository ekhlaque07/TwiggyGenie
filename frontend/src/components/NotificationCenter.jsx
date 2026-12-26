import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Check,
  CheckCheck,
  Clock3,
  LoaderCircle,
  ShoppingBag,
} from "lucide-react";

import api from "../api/axios";
import "./NotificationCenter.css";

const formatNotificationDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

export default function NotificationCenter() {
  const navigate = useNavigate();
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);

    try {
      const response = await api.get("/notifications");

      setNotifications(response.data.notifications || []);
      setUnreadCount(Number(response.data.unreadCount || 0));
      setError("");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load notifications."
      );
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(true);

    const interval = window.setInterval(() => {
      loadNotifications(false);
    }, 45000);

    return () => window.clearInterval(interval);
  }, [loadNotifications]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const toggleNotifications = () => {
    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen) {
      loadNotifications(true);
    }
  };

  const markAsRead = async (notificationId) => {
    if (updatingId) return;

    const current = notifications.find(
      (item) => item._id === notificationId
    );

    if (!current || current.isRead) return;

    setUpdatingId(notificationId);

    try {
      await api.patch(`/notifications/${notificationId}/read`);

      setNotifications((items) =>
        items.map((item) =>
          item._id === notificationId
            ? { ...item, isRead: true }
            : item
        )
      );

      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Could not update this notification."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const markAllAsRead = async () => {
    if (markingAll || unreadCount === 0) return;

    setMarkingAll(true);

    try {
      await api.patch("/notifications/read-all");

      setNotifications((items) =>
        items.map((item) => ({ ...item, isRead: true }))
      );

      setUnreadCount(0);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Could not update notifications."
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      await markAsRead(notification._id);
    }

    setOpen(false);
    navigate("/orders");
  };

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        type="button"
        className="topbar-icon-button notification-trigger"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        title="Notifications"
        onClick={toggleNotifications}
      >
        <Bell size={19} />

        {unreadCount > 0 && (
          <span className="notification-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notification-dropdown">
          <div className="notification-dropdown-header">
            <div>
              <h3>Notifications</h3>
              <span>
                {unreadCount > 0
                  ? `${unreadCount} unread`
                  : "You're all caught up"}
              </span>
            </div>

            <button
              type="button"
              className="notification-mark-all"
              onClick={markAllAsRead}
              disabled={unreadCount === 0 || markingAll}
            >
              {markingAll ? (
                <LoaderCircle size={15} className="notification-spinner" />
              ) : (
                <CheckCheck size={15} />
              )}
              Mark all read
            </button>
          </div>

          {error && (
            <div className="notification-error" role="alert">
              {error}
              <button type="button" onClick={() => setError("")}>
                Dismiss
              </button>
            </div>
          )}

          <div className="notification-list">
            {loading ? (
              <div className="notification-empty">
                <LoaderCircle
                  size={22}
                  className="notification-spinner"
                />
                <span>Loading notifications...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="notification-empty">
                <Bell size={25} />
                <strong>No notifications yet</strong>
                <span>Order updates will appear here.</span>
              </div>
            ) : (
              notifications.map((notification) => (
                <button
                  type="button"
                  key={notification._id}
                  className={`notification-item ${
                    notification.isRead ? "" : "notification-item-unread"
                  }`}
                  onClick={() => openNotification(notification)}
                >
                  <span className="notification-item-icon">
                    <ShoppingBag size={18} />
                  </span>

                  <span className="notification-item-content">
                    <strong>{notification.title}</strong>
                    <span>{notification.message}</span>
                    <small>
                      <Clock3 size={12} />
                      {formatNotificationDate(notification.createdAt)}
                    </small>
                  </span>

                  {!notification.isRead && (
                    <span className="notification-unread-dot" />
                  )}

                  {updatingId === notification._id && (
                    <LoaderCircle
                      size={15}
                      className="notification-spinner"
                    />
                  )}
                </button>
              ))
            )}
          </div>

          <button
            type="button"
            className="notification-footer"
            onClick={() => {
              setOpen(false);
              navigate("/orders");
            }}
          >
            View my orders
            <Check size={15} />
          </button>
        </div>
      )}
    </div>
  );
}