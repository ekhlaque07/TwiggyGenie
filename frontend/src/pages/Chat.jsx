
import { useEffect, useState } from "react";
import { History, X } from "lucide-react";

import ChatContent from "./ChatContent";
import ConversationHistory from "../components/ConversationHistory";

import "./ChatResponsive.css";

export default function Chat() {
  const [historyOpen, setHistoryOpen] = useState(false);

  const closeHistory = () => {
    setHistoryOpen(false);
  };

  const openHistory = () => {
    setHistoryOpen(true);
  };

  // Close the history drawer when Escape is pressed.
  useEffect(() => {
    if (!historyOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeHistory();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [historyOpen]);

  return (
    <div
      className={`chat-workspace ${
        historyOpen ? "chat-workspace-history-open" : ""
      }`}
    >
      <ConversationHistory onClose={closeHistory} />

      <div className="chat-workspace-main">
        <ChatContent />
      </div>

      {!historyOpen && (
        <button
          type="button"
          className="chat-mobile-history-toggle"
          onClick={openHistory}
          aria-label="Open conversation history"
          aria-expanded={historyOpen}
          aria-controls="conversation-history"
        >
          <History size={18} />
          <span>History</span>
        </button>
      )}

      {historyOpen && (
        <>
          <button
            type="button"
            className="chat-history-backdrop"
            onClick={closeHistory}
            aria-label="Close conversation history"
          />

          <button
            type="button"
            className="chat-history-close"
            onClick={closeHistory}
            aria-label="Close conversation history"
          >
            <X size={19} />
          </button>
        </>
      )}
    </div>
  );
}
