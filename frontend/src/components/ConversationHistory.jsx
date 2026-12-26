
import { useCallback, useEffect, useState } from "react";
import {
  MessageCircle,
  Plus,
  Trash2,
  LoaderCircle,
  MessageSquare,
} from "lucide-react";

import api from "../api/axios";
import "./ConversationHistory.css";

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong. Please try again.";

const formatDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
};

export default function ConversationHistory({ onClose }) {
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");

  const loadConversations = useCallback(async () => {
    try {
      const response = await api.get("/ai/conversations", {
        params: {
          page: 1,
          limit: 50,
        },
      });

      setConversations(response.data.conversations || []);
      setError("");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();

    const interval = window.setInterval(() => {
      loadConversations();
    }, 15000);

    return () => window.clearInterval(interval);
  }, [loadConversations]);

  const clickExistingChatButton = async (selector, index = null) => {
    // The original ChatContent still owns conversation state.
    // Its original history panel is visually hidden by ChatResponsive.css.
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const buttons = document.querySelectorAll(
        ".chat-workspace-main .chat-history-item"
      );

      if (selector === "new") {
        const newButton = document.querySelector(
          ".chat-workspace-main .chat-history-new"
        );

        if (newButton && !newButton.disabled) {
          newButton.click();
          return true;
        }
      } else if (buttons[index] && !buttons[index].disabled) {
        buttons[index].click();
        return true;
      }

      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }

    return false;
  };

  const openConversation = async (conversation, index) => {
    setError("");

    const opened = await clickExistingChatButton("conversation", index);

    if (!opened) {
      setError("Could not open this conversation. Please try again.");
      return;
    }

    setSelectedId(conversation._id);
    onClose?.();
  };

  const startNewConversation = async () => {
    setError("");

    const opened = await clickExistingChatButton("new");

    if (!opened) {
      setError("Could not start a new conversation. Please try again.");
      return;
    }

    setSelectedId(null);
    onClose?.();
  };

  const deleteConversation = async (event, conversation) => {
    event.stopPropagation();

    if (deletingId) return;

    const confirmed = window.confirm(
      `Delete "${conversation.title || "this conversation"}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(conversation._id);
    setError("");

    try {
      await api.delete(
        `/ai/conversations/${encodeURIComponent(conversation._id)}`
      );

      setConversations((items) =>
        items.filter((item) => item._id !== conversation._id)
      );

      if (selectedId === conversation._id) {
        await clickExistingChatButton("new");
        setSelectedId(null);
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <aside
      id="conversation-history"
      className="conversation-history-panel"
    >
      <div className="conversation-history-heading">
        <div>
          <span className="conversation-history-eyebrow">
            YOUR ASSISTANT
          </span>
          <h2>Conversations</h2>
        </div>

        <button
          type="button"
          className="conversation-history-new-icon"
          onClick={startNewConversation}
          title="New conversation"
          aria-label="New conversation"
        >
          <Plus size={19} />
        </button>
      </div>

      <button
        type="button"
        className="conversation-history-new-button"
        onClick={startNewConversation}
      >
        <Plus size={17} />
        New conversation
      </button>

      {error && (
        <div className="conversation-history-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      <div className="conversation-history-list">
        {loading ? (
          <div className="conversation-history-state">
            <LoaderCircle
              size={19}
              className="conversation-history-spinner"
            />
            Loading conversations...
          </div>
        ) : conversations.length === 0 ? (
          <div className="conversation-history-state">
            <MessageSquare size={24} />
            <strong>No conversations yet</strong>
            <span>Start chatting with Genie.</span>
          </div>
        ) : (
          conversations.map((conversation, index) => (
            <div
              key={conversation._id}
              className={`conversation-history-item ${
                selectedId === conversation._id
                  ? "conversation-history-item-active"
                  : ""
              }`}
            >
              <button
                type="button"
                className="conversation-history-open"
                onClick={() => openConversation(conversation, index)}
              >
                <MessageCircle size={17} />

                <span className="conversation-history-copy">
                  <strong>
                    {conversation.title || "New conversation"}
                  </strong>

                  <small>
                    {conversation.lastMessage?.content ||
                      formatDate(conversation.updatedAt)}
                  </small>

                  <time>
                    {formatDate(conversation.updatedAt)}
                  </time>
                </span>
              </button>

              <button
                type="button"
                className="conversation-history-delete"
                onClick={(event) =>
                  deleteConversation(event, conversation)
                }
                disabled={deletingId === conversation._id}
                title="Delete conversation"
                aria-label={`Delete ${
                  conversation.title || "conversation"
                }`}
              >
                {deletingId === conversation._id ? (
                  <LoaderCircle
                    size={16}
                    className="conversation-history-spinner"
                  />
                ) : (
                  <Trash2 size={16} />
                )}
              </button>
            </div>
          ))
        )}
      </div>

      <div className="conversation-history-footer">
        <MessageCircle size={16} />
        <span>Your conversations</span>
        <strong>{conversations.length}</strong>
      </div>
    </aside>
  );
}
