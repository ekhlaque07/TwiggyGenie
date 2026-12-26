
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  MapPin,
  Package,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import api from '../api/axios'
import './OrderDetails.css'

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
    month: 'long',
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
    ready: 'preparing',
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
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

const paymentLabels = {
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded',
}

const trackingSteps = [
  {
    key: 'placed',
    label: 'Order placed',
    description: 'Your order has been received.',
  },
  {
    key: 'accepted',
    label: 'Accepted',
    description: 'The restaurant has accepted your order.',
  },
  {
    key: 'preparing',
    label: 'Preparing',
    description: 'Your food is being prepared.',
  },
  {
    key: 'out_for_delivery',
    label: 'Out for delivery',
    description: 'Your order is on its way.',
  },
  {
    key: 'delivered',
    label: 'Delivered',
    description: 'Your order has been delivered.',
  },
]

export default function OrderDetails() {
  const { id } = useParams()

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const fetchOrder = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true)
      } else {
        setRefreshing(true)
      }

      setError('')

      const response = await api.get(
        `/orders/${encodeURIComponent(id)}`
      )

      const fetchedOrder = response.data?.data

      if (!fetchedOrder) {
        throw new Error('Order information was not returned.')
      }

      setOrder(fetchedOrder)
      return fetchedOrder
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Unable to load this order. Please try again.'
      )

      return null
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [id])

  useEffect(() => {
    fetchOrder()
  }, [fetchOrder])

  const handleCancelOrder = async () => {
    if (!order || cancelling) return

    const confirmed = window.confirm(
      'Are you sure you want to cancel this order? This action cannot be undone.'
    )

    if (!confirmed) return

    try {
      setCancelling(true)
      setError('')
      setNotice('')

      const response = await api.patch(
        `/orders/${encodeURIComponent(id)}/cancel`
      )

      const updatedOrder = response.data?.data

      if (updatedOrder) {
        setOrder(updatedOrder)
      } else {
        await fetchOrder(false)
      }

      setNotice(
        response.data?.message ||
          'Your order has been cancelled successfully.'
      )
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to cancel this order. Please try again.'
      )
    } finally {
      setCancelling(false)
    }
  }

  if (loading) {
    return (
      <section className="order-details-page">
        <div className="order-details-loading app-card">
          <RefreshCw
            className="order-details-spinner"
            size={25}
          />
          <p>Loading order details...</p>
        </div>
      </section>
    )
  }

  if (error && !order) {
    return (
      <section className="order-details-page">
        <Link to="/orders" className="order-back-link">
          <ArrowLeft size={17} />
          Back to My Orders
        </Link>

        <div className="order-details-error" role="alert">
          {error}
        </div>

        <button
          type="button"
          className="app-button"
          onClick={() => fetchOrder()}
        >
          Try again
        </button>
      </section>
    )
  }

  if (!order) return null

  const restaurantName =
    order.restaurantSnapshot?.name ||
    order.restaurant?.name ||
    'Restaurant'

  const address = order.deliveryAddress || {}
  const normalizedStatus = normalizeStatus(order.status)

  const canCancel = ['placed', 'accepted'].includes(
    normalizedStatus
  )

  const items = order.items || []

  const orderStatus =
    statusLabels[normalizedStatus] ||
    normalizedStatus.replaceAll('_', ' ')

  const paymentStatus =
    paymentLabels[String(order.paymentStatus || '').toLowerCase()] ||
    order.paymentStatus ||
    'Not specified'

  const currentStepIndex = trackingSteps.findIndex(
    (step) => step.key === normalizedStatus
  )

  const isCancelled = normalizedStatus === 'cancelled'
  const isDelivered = normalizedStatus === 'delivered'

  return (
    <section className="order-details-page">
      <Link to="/orders" className="order-back-link">
        <ArrowLeft size={17} />
        Back to My Orders
      </Link>

      <div className="order-details-heading">
        <div>
          <span className="order-details-eyebrow">
            ORDER INFORMATION
          </span>

          <h1>Order Details</h1>

          <p>
            Order #{order.orderNumber || order._id}
          </p>
        </div>

        <div className="order-heading-actions">
          <span
            className={`order-details-status status-${normalizedStatus}`}
          >
            {orderStatus}
          </span>

          <button
            type="button"
            className="order-refresh-button"
            onClick={() => fetchOrder(false)}
            disabled={refreshing || cancelling}
            aria-label="Refresh order status"
          >
            <RefreshCw
              size={16}
              className={refreshing ? 'order-details-spinner' : ''}
            />
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="order-details-notice" role="status">
          {notice}
        </div>
      )}

      {error && (
        <div className="order-details-error" role="alert">
          {error}
        </div>
      )}

      <div className="order-details-layout">
        <div className="order-details-main">
          {/* Order tracking */}
          <div className="order-info-card app-card">
            <div className="order-info-header">
              <Package size={19} />
              <h2>Order tracking</h2>
            </div>

            {isCancelled ? (
              <div className="order-tracking-cancelled">
                <XCircle size={23} />
                <div>
                  <strong>Order cancelled</strong>
                  <p>
                    This order is no longer being processed.
                  </p>
                </div>
              </div>
            ) : (
              <div className="order-tracking">
                {trackingSteps.map((step, index) => {
                  const completed =
                    currentStepIndex >= 0 &&
                    index <= currentStepIndex

                  const current = index === currentStepIndex

                  return (
                    <div
                      className={`order-tracking-step ${
                        completed ? 'is-completed' : ''
                      } ${current ? 'is-current' : ''}`}
                      key={step.key}
                    >
                      <div className="order-tracking-marker">
                        {completed ? (
                          <Check size={15} />
                        ) : (
                          <span>{index + 1}</span>
                        )}
                      </div>

                      {index < trackingSteps.length - 1 && (
                        <div className="order-tracking-connector" />
                      )}

                      <div className="order-tracking-content">
                        <strong>{step.label}</strong>
                        <p>{step.description}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {isDelivered && (
              <p className="order-delivered-message">
                Your order has been successfully delivered.
              </p>
            )}
          </div>

          {/* Order overview */}
          <div className="order-info-card app-card">
            <div className="order-info-header">
              <Package size={19} />
              <h2>Order overview</h2>
            </div>

            <div className="order-info-grid">
              <div>
                <span>Restaurant</span>
                <strong>{restaurantName}</strong>
              </div>

              <div>
                <span>Order date</span>
                <strong>{formatDate(order.createdAt)}</strong>
              </div>

              <div>
                <span>Order status</span>
                <strong className="order-capitalize">
                  {orderStatus}
                </strong>
              </div>

              <div>
                <span>Payment method</span>
                <strong className="order-capitalize">
                  {order.paymentMethod || 'Not specified'}
                </strong>
              </div>

              <div>
                <span>Payment status</span>
                <strong className="order-capitalize">
                  {paymentStatus}
                </strong>
              </div>
            </div>
          </div>

          {/* Ordered items */}
          <div className="order-info-card app-card">
            <div className="order-info-header">
              <Package size={19} />
              <h2>Items ordered</h2>
            </div>

            {items.length === 0 ? (
              <p className="order-no-items">
                No item information is available.
              </p>
            ) : (
              <div className="order-detail-items">
                {items.map((item, index) => (
                  <div
                    className="order-detail-item"
                    key={
                      item._id ||
                      item.dishExternalId ||
                      index
                    }
                  >
                    <div className="order-detail-item-name">
                      <strong>{item.name || 'Dish'}</strong>

                      <span>
                        {formatPrice(item.unitPrice)} ×{' '}
                        {item.quantity}
                      </span>
                    </div>

                    <strong>
                      {formatPrice(
                        item.lineTotal ??
                          Number(item.unitPrice || 0) *
                            Number(item.quantity || 0)
                      )}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Delivery address */}
          <div className="order-info-card app-card">
            <div className="order-info-header">
              <MapPin size={19} />
              <h2>Delivery address</h2>
            </div>

            <div className="order-address">
              <strong>
                {address.line1 || 'Address unavailable'}
              </strong>

              {address.line2 && (
                <span>{address.line2}</span>
              )}

              <span>
                {[
                  address.city,
                  address.state,
                  address.pincode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>

              {address.phone && (
                <span>Phone: {address.phone}</span>
              )}
            </div>
          </div>
        </div>

        {/* Payment summary and cancellation */}
        <aside className="order-details-sidebar">
          <div className="order-info-card app-card">
            <h2 className="order-total-heading">
              Payment summary
            </h2>

            <div className="order-price-row">
              <span>Item subtotal</span>
              <strong>{formatPrice(order.subtotal)}</strong>
            </div>

            <div className="order-price-row">
              <span>Delivery fee</span>
              <strong>{formatPrice(order.deliveryFee)}</strong>
            </div>

            <div className="order-price-total">
              <span>Total amount</span>
              <strong>{formatPrice(order.totalAmount)}</strong>
            </div>

            <p className="order-payment-note">
              Payment status: {paymentStatus}
            </p>
          </div>

          {canCancel && (
            <div className="order-cancel-card app-card">
              <h3>Need to cancel?</h3>

              <p>
                You can cancel this order while it is placed or
                accepted by the restaurant.
              </p>

              <button
                type="button"
                className="order-cancel-button"
                onClick={handleCancelOrder}
                disabled={cancelling}
              >
                {cancelling ? (
                  <>
                    <RefreshCw
                      size={16}
                      className="order-details-spinner"
                    />
                    Cancelling...
                  </>
                ) : (
                  <>
                    <XCircle size={16} />
                    Cancel order
                  </>
                )}
              </button>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
