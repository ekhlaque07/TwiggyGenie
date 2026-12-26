import { useCallback, useEffect, useState } from 'react'
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Utensils,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  Pencil,
  Star,
  X,
  Save,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import api from '../api/axios'
import './Cart.css'

const formatPrice = (price) =>
  `₹${Number(price || 0).toLocaleString('en-IN')}`

const initialAddress = {
  line1: '',
  line2: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
}

const getAddressFields = (savedAddress) => ({
  line1: savedAddress.line1 || savedAddress.street || '',
  line2: savedAddress.line2 || '',
  city: savedAddress.city || '',
  state: savedAddress.state || '',
  pincode: savedAddress.pincode || '',
  phone: savedAddress.phone || '',
})

const getErrorMessage = (error, fallback) =>
  error.response?.data?.message ||
  error.response?.data?.error ||
  error.message ||
  fallback

const validateAddress = (address) => {
  if (
    !address.line1.trim() ||
    !address.city.trim() ||
    !address.state.trim() ||
    !address.pincode.trim() ||
    !address.phone.trim()
  ) {
    return 'Please complete all required delivery address fields.'
  }

  if (!/^[0-9]{6}$/.test(address.pincode.trim())) {
    return 'Please enter a valid 6-digit PIN code.'
  }

  if (
    address.phone.trim().length < 10 ||
    address.phone.trim().length > 20
  ) {
    return 'Please enter a valid phone number.'
  }

  return ''
}

export default function Cart() {
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    totalItems,
    subtotal,
    cartNotice,
  } = useCart()

  const [address, setAddress] = useState(initialAddress)
  const [addressLabel, setAddressLabel] = useState('Home')
  const [savedAddresses, setSavedAddresses] = useState([])
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [editingAddressId, setEditingAddressId] = useState('')
  const [saveAddress, setSaveAddress] = useState(false)
  const [makeDefault, setMakeDefault] = useState(false)

  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [loading, setLoading] = useState(false)
  const [addressLoading, setAddressLoading] = useState(true)
  const [addressSaving, setAddressSaving] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [addressMessage, setAddressMessage] = useState('')
  const [addressError, setAddressError] = useState('')
  const [placedOrder, setPlacedOrder] = useState(null)

  const loadSavedAddresses = useCallback(async () => {
    try {
      setAddressLoading(true)

      const response = await api.get('/auth/addresses')
      const addresses = response.data?.data || []

      setSavedAddresses(addresses)

      const defaultAddress =
        addresses.find((item) => item.isDefault) || addresses[0]

      if (defaultAddress) {
        setSelectedAddressId(defaultAddress._id)
        setAddress(getAddressFields(defaultAddress))
        setAddressLabel(defaultAddress.label || 'Home')
      }
    } catch (error) {
      setAddressError(
        getErrorMessage(error, 'Unable to load your saved addresses.')
      )
    } finally {
      setAddressLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSavedAddresses()
  }, [loadSavedAddresses])

  const handleAddressChange = (event) => {
    const { name, value } = event.target

    setAddress((current) => ({
      ...current,
      [name]: value,
    }))

    if (!editingAddressId) {
      setSelectedAddressId('')
    }

    setAddressError('')
    setAddressMessage('')
  }

  const handleSelectAddress = (savedAddress) => {
    setSelectedAddressId(savedAddress._id)
    setAddress(getAddressFields(savedAddress))
    setAddressLabel(savedAddress.label || 'Home')
    setEditingAddressId('')
    setSaveAddress(false)
    setMakeDefault(false)
    setAddressError('')
    setAddressMessage('Saved address selected.')
    setCheckoutError('')
  }

  const handleStartNewAddress = () => {
    setAddress(initialAddress)
    setAddressLabel('Home')
    setSelectedAddressId('')
    setEditingAddressId('')
    setSaveAddress(true)
    setMakeDefault(savedAddresses.length === 0)
    setAddressError('')
    setAddressMessage('')
    setCheckoutError('')
  }

  const handleStartEdit = (savedAddress) => {
    setAddress(getAddressFields(savedAddress))
    setAddressLabel(savedAddress.label || 'Home')
    setSelectedAddressId(savedAddress._id)
    setEditingAddressId(savedAddress._id)
    setSaveAddress(false)
    setMakeDefault(Boolean(savedAddress.isDefault))
    setAddressError('')
    setAddressMessage('')
    setCheckoutError('')
  }

  const handleCancelEdit = () => {
    setEditingAddressId('')
    setAddressError('')
    setAddressMessage('')

    const selectedAddress = savedAddresses.find(
      (item) => item._id === selectedAddressId
    )

    if (selectedAddress) {
      setAddress(getAddressFields(selectedAddress))
      setAddressLabel(selectedAddress.label || 'Home')
    } else {
      setAddress(initialAddress)
      setAddressLabel('Home')
    }
  }

  const handleSaveAddress = async () => {
    setAddressError('')
    setAddressMessage('')

    const validationError = validateAddress(address)

    if (validationError) {
      setAddressError(validationError)
      return
    }

    if (!addressLabel.trim()) {
      setAddressError('Please enter an address label.')
      return
    }

    const payload = {
      label: addressLabel.trim(),
      line1: address.line1.trim(),
      line2: address.line2.trim(),
      city: address.city.trim(),
      state: address.state.trim(),
      pincode: address.pincode.trim(),
      phone: address.phone.trim(),
      isDefault: makeDefault,
    }

    try {
      setAddressSaving(true)

      let response

      if (editingAddressId) {
        response = await api.put(
          `/auth/addresses/${editingAddressId}`,
          payload
        )
      } else {
        response = await api.post('/auth/addresses', payload)
      }

      const savedAddress = response.data?.data

      await loadSavedAddresses()

      if (savedAddress?._id) {
        setSelectedAddressId(savedAddress._id)
        setAddress(getAddressFields(savedAddress))
        setAddressLabel(savedAddress.label || 'Home')
      }

      setEditingAddressId('')
      setSaveAddress(false)
      setMakeDefault(false)
      setAddressMessage(
        editingAddressId
          ? 'Address updated successfully.'
          : 'Address saved successfully.'
      )
    } catch (error) {
      setAddressError(
        getErrorMessage(error, 'Unable to save this address.')
      )
    } finally {
      setAddressSaving(false)
    }
  }

  const handleSetDefault = async (addressId) => {
    try {
      setAddressError('')
      setAddressMessage('')

      await api.patch(`/auth/addresses/${addressId}/default`)

      await loadSavedAddresses()
      setAddressMessage('Default address updated.')
    } catch (error) {
      setAddressError(
        getErrorMessage(error, 'Unable to update the default address.')
      )
    }
  }

  const handleDeleteAddress = async (addressId) => {
    const shouldDelete = window.confirm(
      'Are you sure you want to delete this saved address?'
    )

    if (!shouldDelete) return

    try {
      setAddressError('')
      setAddressMessage('')

      await api.delete(`/auth/addresses/${addressId}`)

      if (selectedAddressId === addressId) {
        setSelectedAddressId('')
        setAddress(initialAddress)
        setAddressLabel('Home')
      }

      if (editingAddressId === addressId) {
        setEditingAddressId('')
      }

      await loadSavedAddresses()
      setAddressMessage('Address deleted successfully.')
    } catch (error) {
      setAddressError(
        getErrorMessage(error, 'Unable to delete this address.')
      )
    }
  }

  const handlePlaceOrder = async (event) => {
    event.preventDefault()
    setCheckoutError('')
    setAddressError('')

    if (items.length === 0) {
      setCheckoutError('Your cart is empty.')
      return
    }

    if (editingAddressId) {
      setCheckoutError(
        'Please save or cancel your address edits before confirming the order.'
      )
      return
    }

    const validationError = validateAddress(address)

    if (validationError) {
      setCheckoutError(validationError)
      return
    }

    const restaurantId = items[0]?.restaurantId

    if (!restaurantId) {
      setCheckoutError(
        'Restaurant information is missing. Remove the items and add them again.'
      )
      return
    }

    const hasMultipleRestaurants = items.some(
      (item) => String(item.restaurantId) !== String(restaurantId)
    )

    if (hasMultipleRestaurants) {
      setCheckoutError(
        'Please order from one restaurant at a time. Remove items from other restaurants before checkout.'
      )
      return
    }

    if (items.some((item) => !item.externalId)) {
      setCheckoutError(
        'Some cart items are missing their dish reference. Remove them and add the dishes again.'
      )
      return
    }

    const orderPayload = {
      restaurantId,
      items: items.map((item) => ({
        // The backend expects the dish externalId, not MongoDB _id.
        dishId: item.externalId,
        quantity: item.quantity,
      })),
      deliveryAddress: {
        line1: address.line1.trim(),
        line2: address.line2.trim(),
        city: address.city.trim(),
        state: address.state.trim(),
        pincode: address.pincode.trim(),
        phone: address.phone.trim(),
      },
      paymentMethod,
    }

    try {
      setLoading(true)

      // Save the newly entered address only when the user opts in.
      if (saveAddress && !selectedAddressId) {
        if (!addressLabel.trim()) {
          throw new Error('Please enter a label for your saved address.')
        }

        await api.post('/auth/addresses', {
          label: addressLabel.trim(),
          line1: address.line1.trim(),
          line2: address.line2.trim(),
          city: address.city.trim(),
          state: address.state.trim(),
          pincode: address.pincode.trim(),
          phone: address.phone.trim(),
          isDefault: makeDefault,
        })

        await loadSavedAddresses()
      }

      const response = await api.post('/orders', orderPayload)
      const order = response.data?.data

      if (!order) {
        throw new Error(
          'The server did not return the order details. Please check your order history.'
        )
      }

      // Clear the cart only after the backend confirms success.
      clearCart()
      setPlacedOrder(order)
    } catch (error) {
      setCheckoutError(
        getErrorMessage(error, 'Unable to place your order. Please try again.')
      )
    } finally {
      setLoading(false)
    }
  }

  if (placedOrder) {
    const orderIdentifier =
      placedOrder.orderNumber || placedOrder._id

    return (
      <section className="cart-page">
        <div className="cart-success app-card">
          <div className="cart-success-icon">
            <CheckCircle2 size={42} />
          </div>

          <h1>Order placed successfully!</h1>

          <p>Your order has been saved successfully.</p>

          {placedOrder.orderNumber && (
            <div className="cart-order-reference">
              <span>Order number</span>
              <strong>{placedOrder.orderNumber}</strong>
            </div>
          )}

          <p className="cart-success-payment">
            Payment method:{' '}
            {placedOrder.paymentMethod === 'online'
              ? 'Online payment'
              : 'Cash on delivery'}
            {placedOrder.paymentMethod === 'online' &&
              ' — payment gateway integration is not available yet. No payment has been collected.'}
          </p>

          <Link
            to={
              orderIdentifier
                ? `/orders/${encodeURIComponent(orderIdentifier)}`
                : '/orders'
            }
            className="app-button"
          >
            View order details
          </Link>

          <p>
            <Link to="/orders" className="cart-continue-link">
              View all orders
            </Link>
          </p>
        </div>
      </section>
    )
  }

  if (items.length === 0) {
    return (
      <section className="cart-page">
        <div className="cart-heading">
          <div>
            <span className="cart-eyebrow">YOUR SELECTION</span>
            <h1>My Cart</h1>
            <p>Your selected dishes will appear here.</p>
          </div>
        </div>

        <div className="cart-empty app-card">
          <div className="cart-empty-icon">
            <ShoppingCart size={34} />
          </div>

          <h2>Your cart is empty</h2>

          <p>Explore restaurants and add your favourite dishes.</p>

          <Link to="/restaurants" className="app-button">
            Explore restaurants
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="cart-page">
      <div className="cart-heading">
        <div>
          <span className="cart-eyebrow">YOUR SELECTION</span>
          <h1>My Cart</h1>

          <p>
            {totalItems} {totalItems === 1 ? 'item' : 'items'} in your cart
          </p>
        </div>

        <button
          type="button"
          className="cart-clear-button"
          onClick={clearCart}
          disabled={loading}
        >
          <Trash2 size={16} />
          Clear cart
        </button>
      </div>

      {cartNotice && (
        <div className="cart-notice" role="alert">
          {cartNotice}
        </div>
      )}

      {checkoutError && (
        <div className="cart-error" role="alert">
          {checkoutError}
        </div>
      )}

      <div className="cart-layout">
        <div className="cart-main-column">
          <div className="cart-items app-card">
            <div className="cart-restaurant-heading">
              <Utensils size={18} />

              <div>
                <strong>{items[0].restaurantName}</strong>
                <span>Restaurant</span>
              </div>
            </div>

            {items.map((item) => (
              <article className="cart-item" key={item.dishId}>
                <div className="cart-item-image">
                  {item.image ? (
                    <img src={item.image} alt={item.name} />
                  ) : (
                    <span>🍽️</span>
                  )}
                </div>

                <div className="cart-item-details">
                  <div className="cart-item-name-row">
                    <span
                      className={`cart-food-indicator ${
                        item.vegType || 'veg'
                      }`}
                    />

                    <h3>{item.name}</h3>
                  </div>

                  <p>{formatPrice(item.price)} each</p>

                  <strong>
                    {formatPrice(item.price * item.quantity)}
                  </strong>
                </div>

                <div className="cart-item-actions">
                  <div className="cart-quantity-control">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.name} quantity`}
                      disabled={loading}
                      onClick={() =>
                        updateQuantity(item.dishId, item.quantity - 1)
                      }
                    >
                      <Minus size={14} />
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      type="button"
                      aria-label={`Increase ${item.name} quantity`}
                      disabled={loading || item.quantity >= 20}
                      onClick={() =>
                        updateQuantity(item.dishId, item.quantity + 1)
                      }
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="cart-remove-button"
                    aria-label={`Remove ${item.name}`}
                    disabled={loading}
                    onClick={() => removeItem(item.dishId)}
                  >
                    <Trash2 size={15} />
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>

          <form
            className="cart-checkout-form app-card"
            onSubmit={handlePlaceOrder}
          >
            <div className="cart-section-heading">
              <div>
                <span className="cart-eyebrow">CHECKOUT</span>
                <h2>Delivery details</h2>
              </div>
            </div>

            <section className="cart-saved-address-section">
              <div className="cart-address-heading">
                <div>
                  <h3>
                    <MapPin size={17} />
                    Saved addresses
                  </h3>
                  <p>Select an address to fill the delivery form.</p>
                </div>

                <button
                  type="button"
                  className="cart-add-address-button"
                  onClick={handleStartNewAddress}
                  disabled={loading || addressSaving}
                >
                  <Plus size={15} />
                  Add new
                </button>
              </div>

              {addressLoading ? (
                <p className="cart-address-status">
                  Loading saved addresses...
                </p>
              ) : savedAddresses.length > 0 ? (
                <div className="cart-saved-address-grid">
                  {savedAddresses.map((savedAddress) => (
                    <article
                      className={`cart-saved-address-card ${
                        selectedAddressId === savedAddress._id
                          ? 'selected'
                          : ''
                      }`}
                      key={savedAddress._id}
                    >
                      <button
                        type="button"
                        className="cart-address-select"
                        onClick={() => handleSelectAddress(savedAddress)}
                        disabled={loading}
                      >
                        <span className="cart-address-card-top">
                          <strong>{savedAddress.label || 'Address'}</strong>

                          {savedAddress.isDefault && (
                            <span className="cart-default-badge">
                              <Star size={11} />
                              Default
                            </span>
                          )}
                        </span>

                        <span>
                          {savedAddress.line1 || savedAddress.street}
                        </span>

                        {savedAddress.line2 && (
                          <span>{savedAddress.line2}</span>
                        )}

                        <span>
                          {savedAddress.city}, {savedAddress.state}
                        </span>

                        <span>
                          {savedAddress.pincode} · {savedAddress.phone}
                        </span>
                      </button>

                      <div className="cart-address-card-actions">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(savedAddress)}
                          disabled={loading || addressSaving}
                        >
                          <Pencil size={13} />
                          Edit
                        </button>

                        {!savedAddress.isDefault && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSetDefault(savedAddress._id)
                            }
                            disabled={loading || addressSaving}
                          >
                            <Star size={13} />
                            Set default
                          </button>
                        )}

                        <button
                          type="button"
                          className="cart-address-delete"
                          onClick={() =>
                            handleDeleteAddress(savedAddress._id)
                          }
                          disabled={loading || addressSaving}
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="cart-no-addresses">
                  You have no saved addresses yet. Enter your delivery
                  details below and save them for your next order.
                </p>
              )}
            </section>

            {(addressError || addressMessage) && (
              <div
                className={
                  addressError
                    ? 'cart-address-feedback error'
                    : 'cart-address-feedback success'
                }
                role="status"
              >
                {addressError || addressMessage}
              </div>
            )}

            <div className="cart-section-heading cart-delivery-heading">
              <div>
                <h3>
                  {editingAddressId
                    ? 'Edit saved address'
                    : selectedAddressId
                      ? 'Selected delivery address'
                      : 'Enter delivery address'}
                </h3>
              </div>

              {editingAddressId && (
                <button
                  type="button"
                  className="cart-cancel-edit-button"
                  onClick={handleCancelEdit}
                  disabled={addressSaving}
                >
                  <X size={14} />
                  Cancel edit
                </button>
              )}
            </div>

            <div className="cart-address-label-row">
              <label className="cart-field">
                Address label *
                <select
                  value={addressLabel}
                  onChange={(event) => setAddressLabel(event.target.value)}
                  disabled={loading || addressSaving}
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Other">Other</option>
                </select>
              </label>
            </div>

            <div className="cart-form-grid">
              <label className="cart-field cart-field-full">
                Address line 1 *
                <input
                  type="text"
                  name="line1"
                  value={address.line1}
                  onChange={handleAddressChange}
                  placeholder="House number, building, street"
                  maxLength={200}
                  required
                  disabled={loading || addressSaving}
                />
              </label>

              <label className="cart-field cart-field-full">
                Address line 2
                <input
                  type="text"
                  name="line2"
                  value={address.line2}
                  onChange={handleAddressChange}
                  placeholder="Landmark, area (optional)"
                  maxLength={200}
                  disabled={loading || addressSaving}
                />
              </label>

              <label className="cart-field">
                City *
                <input
                  type="text"
                  name="city"
                  value={address.city}
                  onChange={handleAddressChange}
                  placeholder="Your city"
                  maxLength={100}
                  required
                  disabled={loading || addressSaving}
                />
              </label>

              <label className="cart-field">
                State *
                <input
                  type="text"
                  name="state"
                  value={address.state}
                  onChange={handleAddressChange}
                  placeholder="Your state"
                  maxLength={100}
                  required
                  disabled={loading || addressSaving}
                />
              </label>

              <label className="cart-field">
                PIN code *
                <input
                  type="text"
                  name="pincode"
                  value={address.pincode}
                  onChange={handleAddressChange}
                  placeholder="6-digit PIN code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  inputMode="numeric"
                  required
                  disabled={loading || addressSaving}
                />
              </label>

              <label className="cart-field">
                Phone number *
                <input
                  type="tel"
                  name="phone"
                  value={address.phone}
                  onChange={handleAddressChange}
                  placeholder="Contact number"
                  maxLength={20}
                  required
                  disabled={loading || addressSaving}
                />
              </label>
            </div>

            {editingAddressId ? (
              <div className="cart-save-address-panel">
                <label className="cart-save-address-option">
                  <input
                    type="checkbox"
                    checked={makeDefault}
                    onChange={(event) =>
                      setMakeDefault(event.target.checked)
                    }
                  />
                  Set this as my default address
                </label>

                <button
                  type="button"
                  className="app-button cart-save-address-button"
                  onClick={handleSaveAddress}
                  disabled={addressSaving || loading}
                >
                  {addressSaving ? (
                    <LoaderCircle className="cart-loading-icon" size={17} />
                  ) : (
                    <Save size={16} />
                  )}
                  Save changes
                </button>
              </div>
            ) : !selectedAddressId ? (
              <div className="cart-save-address-panel">
                <label className="cart-save-address-option">
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(event) =>
                      setSaveAddress(event.target.checked)
                    }
                    disabled={loading}
                  />
                  Save this address to my account for future orders
                </label>

                {saveAddress && (
                  <label className="cart-save-address-option cart-default-option">
                    <input
                      type="checkbox"
                      checked={makeDefault}
                      onChange={(event) =>
                        setMakeDefault(event.target.checked)
                      }
                      disabled={loading}
                    />
                    Make this my default address
                  </label>
                )}
              </div>
            ) : null}

            <div className="cart-payment-section">
              <h3>Payment method</h3>

              <label className="cart-payment-option">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cash"
                  checked={paymentMethod === 'cash'}
                  onChange={(event) =>
                    setPaymentMethod(event.target.value)
                  }
                />

                <span>
                  <strong>Cash on delivery</strong>
                  <small>Pay when your order arrives.</small>
                </span>
              </label>

              <label className="cart-payment-option">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="online"
                  checked={paymentMethod === 'online'}
                  onChange={(event) =>
                    setPaymentMethod(event.target.value)
                  }
                />

                <span>
                  <strong>Online payment</strong>
                  <small>
                    Payment gateway integration is not available yet.
                    This order will remain unpaid.
                  </small>
                </span>
              </label>
            </div>

            <div className="cart-confirmation-note">
              Review your items and delivery details before confirming.
              Clicking Confirm Order will create an order in the backend.
            </div>

            <button
              type="submit"
              className="app-button cart-place-order-button"
              disabled={loading || addressSaving || items.length === 0}
            >
              {loading ? (
                <>
                  <LoaderCircle
                    className="cart-loading-icon"
                    size={18}
                  />
                  Placing order...
                </>
              ) : (
                'Confirm Order'
              )}
            </button>
          </form>
        </div>

        <aside className="cart-summary app-card">
          <h2>Order summary</h2>

          <div className="cart-summary-row">
            <span>Items ({totalItems})</span>
            <strong>{formatPrice(subtotal)}</strong>
          </div>

          <div className="cart-summary-row">
            <span>Delivery fee</span>
            <span>Calculated by server</span>
          </div>

          <div className="cart-summary-row cart-total-row">
            <strong>Estimated subtotal</strong>
            <strong>{formatPrice(subtotal)}</strong>
          </div>

          <p className="cart-summary-note">
            This is an estimate based on the prices currently displayed.
            The backend checks current dish prices, availability, minimum
            order value and delivery fee before creating your order.
          </p>

          <Link to="/restaurants" className="cart-continue-link">
            Continue browsing
          </Link>
        </aside>
      </div>
    </section>
  )
}