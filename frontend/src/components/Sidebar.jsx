
import {
  Home,
  MessageCircle,
  ClipboardList,
  Heart,
  Clock3,
  Utensils,
  X,
  LogOut,
  Store,
  Search,
  ShoppingCart,
  UserRound,
} from 'lucide-react'

import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import './Sidebar.css'

const navigation = [
  { label: 'Dashboard', path: '/', icon: Home },
  { label: 'Restaurants', path: '/restaurants', icon: Store },
  { label: 'Search Dishes', path: '/dishes', icon: Search },
  { label: 'My Cart', path: '/cart', icon: ShoppingCart, showCartCount: true },
  { label: 'AI Food Assistant', path: '/chat', icon: MessageCircle },
  { label: 'My Orders', path: '/orders', icon: ClipboardList },
  { label: 'Favourites', path: '/favourites', icon: Heart },
  { label: 'Order History', path: '/history', icon: Clock3 },
]

export default function Sidebar({ onClose, mobileOpen = false }) {
  const { user, logout } = useAuth()
  const { totalItems } = useCart()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    onClose?.()
    navigate('/login', { replace: true })
  }

  const initials = user?.name
    ? user.name.trim().charAt(0).toUpperCase()
    : 'U'

  return (
    <>
      {mobileOpen && (
        <button
          className="sidebar-overlay"
          aria-label="Close navigation"
          onClick={onClose}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Utensils size={22} />
          </div>

          <div className="brand-copy">
            <span className="brand-name">
              Twiggy<span>Genie</span>
            </span>
            <span className="brand-caption">YOUR FOOD COMPANION</span>
          </div>

          <button
            className="sidebar-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="sidebar-section-label">MENU</div>

        <nav className="sidebar-navigation">
          {navigation.map(({ label, path, icon: Icon, showCartCount }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
              }
            >
              <Icon size={19} strokeWidth={1.9} />

              <span>{label}</span>

              {showCartCount && totalItems > 0 && (
                <span className="sidebar-cart-count">
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help-card">
            <div className="help-icon">
              <MessageCircle size={19} />
            </div>

            <strong>Need a hand?</strong>
            <p>Your food assistant is always ready to help.</p>

            <NavLink to="/chat" onClick={onClose}>
              Chat with Genie <span>→</span>
            </NavLink>
          </div>

          <NavLink
            to="/profile"
            onClick={onClose}
            className={({ isActive }) =>
              `sidebar-user sidebar-profile-link ${
                isActive ? 'sidebar-profile-active' : ''
              }`
            }
          >
            <div className="sidebar-user-avatar">{initials}</div>

            <div className="sidebar-user-info">
              <strong>{user?.name || 'User'}</strong>
              <span>{user?.email || ''}</span>
            </div>

            <UserRound className="sidebar-profile-icon" size={17} />
          </NavLink>

          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>

          <div className="sidebar-footer">
            Made with care, for food lovers.
          </div>
        </div>
      </aside>
    </>
  )
}
