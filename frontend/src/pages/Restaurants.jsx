import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  Star,
  Clock,
  MapPin,
  SlidersHorizontal,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Utensils,
} from 'lucide-react'

import api from '../api/axios'
import './Restaurants.css'

const initialFilters = {
  search: '',
  city: '',
  cuisine: '',
  minRating: '',
  maxPriceBand: '',
  isOpen: '',
  sort: 'rating',
}

const formatPriceBand = (priceBand) => {
  const band = Number(priceBand)

  if (!Number.isFinite(band) || band <= 0) {
    return 'Price unavailable'
  }

  return '₹'.repeat(Math.min(band, 4))
}

const getDeliveryTime = (deliveryTime) => {
  if (!deliveryTime) return 'Delivery time unavailable'

  const min = deliveryTime.min
  const max = deliveryTime.max

  if (min != null && max != null) {
    return `${min}–${max} min`
  }

  if (max != null) return `Up to ${max} min`
  if (min != null) return `From ${min} min`

  return 'Delivery time unavailable'
}

const getRestaurantCity = (restaurant) =>
  restaurant?.address?.city || 'Location unavailable'

function RestaurantCard({ restaurant }) {
  const isOpen = Boolean(restaurant.isOpen)

  return (
    <article className="restaurant-card">
      <Link
        to={`/restaurants/${encodeURIComponent(restaurant._id)}`}
        className="restaurant-card-image-link"
        aria-label={`View ${restaurant.name} menu`}
      >
        <div className="restaurant-card-image">
          {restaurant.image ? (
            <img
              src={restaurant.image}
              alt={restaurant.name}
              loading="lazy"
            />
          ) : (
            <div className="restaurant-image-placeholder">
              <Utensils size={34} />
              <span>Restaurant</span>
            </div>
          )}

          <span
            className={`restaurant-open-badge ${
              isOpen ? 'is-open' : 'is-closed'
            }`}
          >
            <span className="restaurant-open-dot" />
            {isOpen ? 'Open' : 'Closed'}
          </span>
        </div>
      </Link>

      <div className="restaurant-card-content">
        <div className="restaurant-card-title-row">
          <Link
            to={`/restaurants/${encodeURIComponent(restaurant._id)}`}
            className="restaurant-card-title"
          >
            {restaurant.name}
          </Link>

          {restaurant.rating != null && (
            <span className="restaurant-rating">
              <Star size={14} fill="currentColor" />
              {Number(restaurant.rating).toFixed(1)}
            </span>
          )}
        </div>

        <p className="restaurant-card-cuisine">
          {Array.isArray(restaurant.cuisine) &&
          restaurant.cuisine.length > 0
            ? restaurant.cuisine.join(' · ')
            : 'Cuisine information unavailable'}
        </p>

        {restaurant.description && (
          <p className="restaurant-card-description">
            {restaurant.description}
          </p>
        )}

        <div className="restaurant-card-meta">
          <span>
            <Clock size={14} />
            {getDeliveryTime(restaurant.deliveryTime)}
          </span>

          <span>
            <MapPin size={14} />
            {getRestaurantCity(restaurant)}
          </span>
        </div>

        <div className="restaurant-card-footer">
          <span className="restaurant-price-band">
            {formatPriceBand(restaurant.priceBand)}
            <span> price range</span>
          </span>

          <Link
            to={`/restaurants/${encodeURIComponent(restaurant._id)}`}
            className="restaurant-view-menu"
          >
            View menu
          </Link>
        </div>
      </div>
    </article>
  )
}

export default function Restaurants() {
  const [restaurants, setRestaurants] = useState([])
  const [pagination, setPagination] = useState(null)

  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const fetchRestaurants = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = {
        page,
        limit: 12,
        sort: filters.sort,
      }

      Object.entries(filters).forEach(([key, value]) => {
        if (value !== '' && key !== 'sort') {
          params[key] = value
        }
      })

      const response = await api.get('/restaurants', { params })

      setRestaurants(response.data?.data || [])
      setPagination(response.data?.pagination || null)
    } catch (err) {
      setRestaurants([])
      setPagination(null)
      setError(
        err.response?.data?.message ||
          'Unable to load restaurants. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [filters, page])

  useEffect(() => {
    fetchRestaurants()
  }, [fetchRestaurants, refreshKey])

  const updateFilter = (key, value) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }))
    setPage(1)
  }

  const resetFilters = () => {
    setFilters(initialFilters)
    setPage(1)
  }

  const handleRetry = () => {
    setRefreshKey((current) => current + 1)
  }

  const totalPages = pagination?.totalPages || 1
  const totalRestaurants = pagination?.total ?? restaurants.length

  return (
    <section className="restaurants-page">
      <div className="restaurants-heading">
        <div>
          <p className="restaurants-eyebrow">EXPLORE FOOD</p>
          <h1>Find your next favourite meal</h1>
          <p className="restaurants-subtitle">
            Explore restaurants and discover food you'll love.
          </p>
        </div>
      </div>

      <div className="restaurants-filter-panel">
        <div className="restaurants-search-wrap">
          <Search size={19} />
          <input
            type="search"
            value={filters.search}
            onChange={(event) =>
              updateFilter('search', event.target.value)
            }
            placeholder="Search restaurants..."
            aria-label="Search restaurants"
          />
        </div>

        <div className="restaurants-filters-heading">
          <SlidersHorizontal size={17} />
          <span>Filters</span>
        </div>

        <div className="restaurants-filter-grid">
          <label className="restaurant-filter-field">
            <span>City</span>
            <input
              type="text"
              value={filters.city}
              onChange={(event) =>
                updateFilter('city', event.target.value)
              }
              placeholder="Enter city"
            />
          </label>

          <label className="restaurant-filter-field">
            <span>Cuisine</span>
            <input
              type="text"
              value={filters.cuisine}
              onChange={(event) =>
                updateFilter('cuisine', event.target.value)
              }
              placeholder="e.g. Indian"
            />
          </label>

          <label className="restaurant-filter-field">
            <span>Minimum rating</span>
            <select
              value={filters.minRating}
              onChange={(event) =>
                updateFilter('minRating', event.target.value)
              }
            >
              <option value="">Any rating</option>
              <option value="3">3.0+</option>
              <option value="3.5">3.5+</option>
              <option value="4">4.0+</option>
              <option value="4.5">4.5+</option>
            </select>
          </label>

          <label className="restaurant-filter-field">
            <span>Price range</span>
            <select
              value={filters.maxPriceBand}
              onChange={(event) =>
                updateFilter('maxPriceBand', event.target.value)
              }
            >
              <option value="">Any price</option>
              <option value="1">₹ Budget</option>
              <option value="2">₹₹ Moderate</option>
              <option value="3">₹₹₹ Premium</option>
              <option value="4">₹₹₹₹ Luxury</option>
            </select>
          </label>

          <label className="restaurant-filter-field">
            <span>Availability</span>
            <select
              value={filters.isOpen}
              onChange={(event) =>
                updateFilter('isOpen', event.target.value)
              }
            >
              <option value="">All restaurants</option>
              <option value="true">Open now</option>
              <option value="false">Closed</option>
            </select>
          </label>

          <label className="restaurant-filter-field">
            <span>Sort by</span>
            <select
              value={filters.sort}
              onChange={(event) =>
                updateFilter('sort', event.target.value)
              }
            >
              <option value="rating">Top rated</option>
              <option value="price_low">Price: low to high</option>
              <option value="price_high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </label>
        </div>

        <div className="restaurants-filter-actions">
          <button
            type="button"
            className="restaurants-reset-button"
            onClick={resetFilters}
          >
            Reset filters
          </button>
        </div>
      </div>

      <div className="restaurants-results-heading">
        <div>
          <h2>Restaurants</h2>
          {!loading && !error && (
            <p>
              {totalRestaurants} restaurant
              {totalRestaurants === 1 ? '' : 's'} found
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="restaurants-state">
          <span className="restaurants-loader" />
          <p>Finding restaurants for you...</p>
        </div>
      ) : error ? (
        <div className="restaurants-state restaurants-error-state">
          <p>{error}</p>
          <button
            type="button"
            className="app-button"
            onClick={handleRetry}
          >
            <RefreshCw size={16} />
            Try again
          </button>
        </div>
      ) : restaurants.length === 0 ? (
        <div className="restaurants-state restaurants-empty-state">
          <div className="restaurants-empty-icon">
            <Utensils size={28} />
          </div>
          <h3>No restaurants found</h3>
          <p>
            Try changing your search or removing some filters.
          </p>
          <button
            type="button"
            className="app-button app-button-secondary"
            onClick={resetFilters}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="restaurants-grid">
            {restaurants.map((restaurant) => (
              <RestaurantCard
                key={restaurant._id}
                restaurant={restaurant}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="restaurants-pagination">
              <button
                type="button"
                className="restaurants-page-button"
                disabled={!pagination?.hasPreviousPage}
                onClick={() => {
                  setPage((current) => Math.max(1, current - 1))
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                aria-label="Previous page"
              >
                <ChevronLeft size={18} />
              </button>

              <span>
                Page {pagination?.page || page} of {totalPages}
              </span>

              <button
                type="button"
                className="restaurants-page-button"
                disabled={!pagination?.hasNextPage}
                onClick={() => {
                  setPage((current) =>
                    Math.min(totalPages, current + 1)
                  )
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                aria-label="Next page"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}