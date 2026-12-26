import { Menu, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import NotificationCenter from "./NotificationCenter";
import "./Topbar.css";

const pageTitles = {
  "/": "Dashboard",
  "/chat": "AI Food Assistant",
  "/orders": "My Orders",
  "/favourites": "Favourites",
  "/history": "Order History",
  "/profile": "My Profile",
  "/restaurants": "Restaurants",
  "/dishes": "Search Dishes",
  "/cart": "My Cart",
};

export default function Topbar({ onMenuClick }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const pageTitle = pageTitles[location.pathname] || "Twiggy Genie";

  const initials = user?.name
    ? user.name.trim().charAt(0).toUpperCase()
    : "U";

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-button"
          onClick={onMenuClick}
          aria-label="Open navigation"
        >
          <Menu size={22} />
        </button>

        <div className="topbar-heading">
          <span className="topbar-eyebrow">
            WELCOME TO TWIGGY GENIE
          </span>
          <h1>{pageTitle}</h1>
        </div>
      </div>

      <div className="topbar-actions">


        <NotificationCenter />

        <button
          type="button"
          className="topbar-avatar"
          title="Open profile"
          aria-label="Open profile"
          onClick={() => navigate("/profile")}
        >
          {initials}
        </button>
      </div>
    </header>
  );
}