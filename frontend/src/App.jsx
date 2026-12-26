
import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import ProtectedRoute from './components/ProtectedRoute'

import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Register from './pages/Register'
import Restaurants from './pages/Restaurants'
import RestaurantDetails from './pages/RestaurantDetails'
import Cart from './pages/Cart'
import DishSearch from './pages/DishSearch'
import Orders from './pages/Orders'
import OrderHistory from './pages/OrderHistory'
import OrderDetails from './pages/OrderDetails'
import Chat from './pages/Chat'
import Profile from './pages/Profile'
import Favourites from "./pages/Favourites";

import './App.css'

function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const closeMenu = () => setMobileMenuOpen(false)

  return (
    <div className="app-layout">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onClose={closeMenu}
      />

      <div className="app-main">
        <Topbar onMenuClick={() => setMobileMenuOpen(true)} />

        <main className="app-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />

            <Route path="/restaurants" element={<Restaurants />} />

            <Route
              path="/restaurants/:id"
              element={<RestaurantDetails />}
            />

            <Route path="/dishes" element={<DishSearch />} />

            <Route path="/cart" element={<Cart />} />

            <Route path="/chat" element={<Chat />} />

            <Route path="/orders" element={<Orders />} />

            <Route path="/history" element={<OrderHistory />} />

            <Route
              path="/orders/:id"
              element={<OrderDetails />}
            />

            <Route path="/profile" element={<Profile />} />

            <Route path="*" element={<Navigate to="/" replace />} />
            <Route path="/favourites" element={<Favourites />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/*" element={<AppLayout />} />
      </Route>
    </Routes>
  )
}
