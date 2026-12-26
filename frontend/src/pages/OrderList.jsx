import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ClipboardList,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Package,
} from 'lucide-react'
import api from '../api/axios'
import './Orders.css'

const formatPrice = (price) =>
  `₹${Number(price || 0).toLocaleString('en-IN')}`

const formatDate = (date) => {
  if (!date) return 'Date unavailable'

  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Date unavailable'
  }

  return parsedDate.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const normalizeStatus = (status) => {
  const value = String(status || '').trim().toLowerCase()

  const aliases = {
    placed: 'placed',
    pending: 'placed',
    accepted: 'accepted',
    confirmed: 'accepted',
    preparing: 'preparing',
    ready: 'ready',
    out_for_delivery: 'out_for_delivery',
    delivered: 'delivered',
    cancelled: 'cancelled',
    canceled: 'cancelled',
  }

  return aliases[value] || value || 'placed'
}

const statusLabels = {
  placed: 'Order placed',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready for pickup',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export default function OrderList({
  group,
  title,
  eyebrow,
  description,
  emptyTitle,
  emptyDescription,
  filters,
}) {
  const [orders, setOrders] = useState([])
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true

    const fetchOrders = async () => {
      try {
        setLoading(true)
        setError('')

        const params = {
          group,
          page,
          limit: 10,
        }

        if (status) {
          params.status = status
        }

        const response = await api.get('/orders', { params })

        if (!active) return

        const responseData = response.data?.data
        const fetchedOrders = Array.isArray(responseData)
          ? responseData
          : Array.isArray(responseData?.orders)
            ? responseData.orders
            : []

        setOrders(fetchedOrders)

        setPagination(
          response.data?.pagination || {
            total: fetchedOrders.length,
            page,
            limit: 10,
            totalPages: 1,
          }
        )
      } catch (err) {
        if (!active) return

        setOrders([])
        setError(
          err.response?.data?.message ||
            'Unable to load your orders. Please try again.'
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    fetchOrders()

    return () => {
      active = false
    }
  }, [group, page, status, refreshKey])

  const handleStatusChange = (event) => {
    setStatus(event.target.value)
    setPage(1)
  }

  const handleRefresh = () => {
    setRefreshKey((current) => current + 1)
  }

  return (
    <section className="orders-page">
      <div className="orders-heading">
        <div>
          <span className="orders-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>

        <button
          type="button"
          className="orders-refresh-button"
          onClick={handleRefresh}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? 'orders-spinner' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="orders-toolbar app-card">
        <div className="orders-count">
          <ClipboardList size={19} />
          <span>
            {pagination.total}{' '}
            {pagination.total === 1 ? 'order' : 'orders'}
          </span>
        </div>

        <label className="orders-filter">
          <span>Filter by status</span>

          <select
            value={status}
            onChange={handleStatusChange}
            disabled={loading}
          >
            <option value="">All statuses</option>

            {filters.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="orders-error" role="alert">
          <span>{error}</span>

          <button type="button" onClick={handleRefresh}>
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="orders-loading app-card">
          <RefreshCw size={24} className="orders-spinner" />
          <p>Loading your orders...</p>
        </div>
      ) : !error && orders.length === 0 ? (
        <div className="orders-empty app-card">
          <div className="orders-empty-icon">
            <Package size={34} />
          </div>

          <h2>{emptyTitle}</h2>

          <p>
            {status
              ? 'There are no orders with this status.'
              : emptyDescription}
          </p>

          <Link to="/restaurants" className="app-button">
            Explore restaurants
          </Link>
        </div>
      ) : !error ? (
        <>
          <div className="orders-list">
            {orders.map((order) => {
              const orderId = order._id || order.orderNumber
              const normalizedStatus = normalizeStatus(order.status)

              const restaurantName =
                order.restaurantSnapshot?.name ||
                order.restaurant?.name ||
                'Restaurant'

              const itemCount = (order.items || []).reduce(
                (total, item) =>
                  total + Number(item.quantity || 0),
                0
              )

              return (
                <article
                  className="order-card app-card"
                  key={orderId}
                >
                  <div className="order-card-top">
                    <div>
                      <span className="order-card-label">
                        ORDER NUMBER
                      </span>

                      <strong>
                        {order.orderNumber || order._id}
                      </strong>
                    </div>

                    <span
                      className={`order-status status-${normalizedStatus}`}
                    >
                      {statusLabels[normalizedStatus] ||
                        normalizedStatus.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div className="order-card-main">
                    <div className="order-card-restaurant">
                      <h2>{restaurantName}</h2>
                      <p>{formatDate(order.createdAt)}</p>
                    </div>

                    <div className="order-card-info">
                      <span>
                        {itemCount}{' '}
                        {itemCount === 1 ? 'item' : 'items'}
                      </span>

                      <strong>
                        {formatPrice(order.totalAmount)}
                      </strong>
                    </div>
                  </div>

                  <div className="order-card-bottom">
                    <span>
                      Payment: {order.paymentMethod || 'Not specified'}
                    </span>

                    <Link
                      to={`/orders/${encodeURIComponent(orderId)}`}
                      className="order-details-link"
                    >
                      {group === 'active' ? 'Track order' : 'View order'}
                      <ChevronRight size={16} />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>

          {pagination.totalPages > 1 && (
            <div className="orders-pagination">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              <span>
                Page {page} of {pagination.totalPages}
              </span>

              <button
                type="button"
                disabled={
                  page >= pagination.totalPages || loading
                }
                onClick={() => setPage((current) => current + 1)}
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </>
      ) : null}
    </section>
  )
}