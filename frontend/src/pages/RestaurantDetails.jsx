import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Star,
  Clock,
  MapPin,
  Search,
  Utensils,
  Flame,
  RefreshCw,
} from "lucide-react";

import api from "../api/axios";
import { useCart } from "../context/CartContext";
import "./RestaurantDetails.css";
import FavouriteButton from "../components/FavouriteButton";

const formatPrice = (price) =>
  `₹${Number(price || 0).toLocaleString("en-IN")}`;

const getDeliveryTime = (deliveryTime) => {
  if (!deliveryTime) return "Delivery time unavailable";

  if (deliveryTime.min != null && deliveryTime.max != null) {
    return `${deliveryTime.min}–${deliveryTime.max} min`;
  }

  if (deliveryTime.max != null) {
    return `Up to ${deliveryTime.max} min`;
  }

  if (deliveryTime.min != null) {
    return `From ${deliveryTime.min} min`;
  }

  return "Delivery time unavailable";
};

const getVegLabel = (vegType) => {
  if (!vegType) return "";

  const normalized = String(vegType).toLowerCase();

  if (normalized === "veg" || normalized === "vegetarian") {
    return "Veg";
  }

  if (
    normalized === "non-veg" ||
    normalized === "nonveg" ||
    normalized === "non_veg"
  ) {
    return "Non-veg";
  }

  if (normalized === "egg") {
    return "Contains egg";
  }

  return String(vegType);
};

function DishCard({ dish, onAdd, adding }) {
  const vegLabel = getVegLabel(dish.vegType);

  return (
    <article className="menu-dish-card">
      <div className="menu-dish-image">
        <FavouriteButton
  dishId={dish._id}
  className="menu-favourite-button"
/>
        {dish.image ? (
          <img src={dish.image} alt={dish.name} loading="lazy" />
        ) : (
          <div className="menu-dish-image-placeholder">
            <Utensils size={25} />
          </div>
        )}
      </div>

      <div className="menu-dish-content">
        <div className="menu-dish-title-row">
          <h3>{dish.name}</h3>

          {vegLabel && (
            <span
              className={`menu-dish-veg ${
                vegLabel === "Veg"
                  ? "is-veg"
                  : vegLabel === "Non-veg"
                    ? "is-non-veg"
                    : "is-other"
              }`}
              title={vegLabel}
            >
              <span />
              {vegLabel}
            </span>
          )}
        </div>

        {dish.description && (
          <p className="menu-dish-description">{dish.description}</p>
        )}

        <div className="menu-dish-details">
          {dish.rating != null && (
            <span className="menu-dish-rating">
              <Star size={13} fill="currentColor" />
              {Number(dish.rating).toFixed(1)}
            </span>
          )}

          {dish.spiceLevel != null && (
            <span className="menu-dish-spice">
              <Flame size={13} />
              Spice level {dish.spiceLevel}
            </span>
          )}

          {dish.jainFriendly && (
            <span className="menu-dish-tag">Jain friendly</span>
          )}
        </div>

        {Array.isArray(dish.allergens) && dish.allergens.length > 0 && (
          <p className="menu-dish-allergens">
            Allergens: {dish.allergens.join(", ")}
          </p>
        )}

        <div className="menu-dish-footer">
          <span className="menu-dish-price">
            {formatPrice(dish.price)}
          </span>

          <button
            type="button"
            className="menu-add-button"
            onClick={() => onAdd(dish)}
            disabled={adding}
          >
            <Plus size={16} />
            {adding ? "Adding..." : "Add"}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function RestaurantDetails() {
  const { id } = useParams();

  const { addItem, cartNotice } = useCart();

  const noticeRef = useRef(null);
  const requestIdRef = useRef(0);

  const [restaurant, setRestaurant] = useState(null);
  const [dishes, setDishes] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [search, setSearch] = useState("");
  const [vegType, setVegType] = useState("");
  const [sort, setSort] = useState("name");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [addingDishId, setAddingDishId] = useState(null);

  const fetchMenu = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;

    setLoading(true);
    setError("");

    try {
      const params = {
        page: 1,
        limit: 50,
        sort,
      };

      if (search.trim()) {
        params.search = search.trim();
      }

      if (vegType) {
        params.vegType = vegType;
      }

      const response = await api.get(
        `/restaurants/${encodeURIComponent(id)}/menu`,
        { params }
      );

      if (currentRequestId !== requestIdRef.current) return;

      const responseData = response.data;

      if (!responseData?.success) {
        throw new Error(
          responseData?.message || "Unable to retrieve restaurant menu."
        );
      }

      setRestaurant(responseData.restaurant || null);
      setDishes(
        Array.isArray(responseData.data) ? responseData.data : []
      );
      setPagination(responseData.pagination || null);
    } catch (err) {
      if (currentRequestId !== requestIdRef.current) return;

      console.error("Restaurant menu loading failed:", err);

      setRestaurant(null);
      setDishes([]);
      setPagination(null);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load this restaurant menu. Please try again."
      );
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [id, search, sort, vegType]);

  useEffect(() => {
    fetchMenu();

    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchMenu, refreshKey]);

  useEffect(() => {
    setNotice("");
  }, [id]);

  const groupedDishes = useMemo(() => {
    return dishes.reduce((groups, dish) => {
      const category = dish.category || "Other dishes";

      if (!groups[category]) {
        groups[category] = [];
      }

      groups[category].push(dish);

      return groups;
    }, {});
  }, [dishes]);

  const handleAdd = async (dish) => {
    if (!restaurant) {
      setNotice("Restaurant information is unavailable.");
      return;
    }

    if (addingDishId) return;

    setAddingDishId(String(dish._id));
    setNotice("");

    try {
      const success = await addItem(dish, restaurant);

      if (success) {
        setNotice(`${dish.name} added to your cart.`);
      } else {
        setNotice(
          cartNotice ||
            "Your cart could not be updated. Please try again."
        );
      }
    } catch (err) {
      console.error("Adding dish to cart failed:", err);
      setNotice(
        err.response?.data?.message ||
          err.message ||
          "Unable to add this dish to your cart."
      );
    } finally {
      setAddingDishId(null);

      requestAnimationFrame(() => {
        noticeRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      });
    }
  };

  const handleRetry = () => {
    setRefreshKey((current) => current + 1);
  };

  const cuisines = Array.isArray(restaurant?.cuisine)
    ? restaurant.cuisine
    : [];

  if (loading && !restaurant) {
    return (
      <section className="restaurant-details-page">
        <div className="restaurant-details-state">
          <span className="restaurant-details-loader" />
          <p>Loading restaurant menu...</p>
        </div>
      </section>
    );
  }

  if (error && !restaurant) {
    return (
      <section className="restaurant-details-page">
        <Link to="/restaurants" className="restaurant-back-link">
          <ArrowLeft size={17} />
          Back to restaurants
        </Link>

        <div className="restaurant-details-state restaurant-details-error">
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
      </section>
    );
  }

  if (!restaurant) {
    return (
      <section className="restaurant-details-page">
        <Link to="/restaurants" className="restaurant-back-link">
          <ArrowLeft size={17} />
          Back to restaurants
        </Link>

        <div className="restaurant-details-state">
          <h2>Restaurant not found</h2>
          <p>This restaurant may no longer be available.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="restaurant-details-page">
      <Link to="/restaurants" className="restaurant-back-link">
        <ArrowLeft size={17} />
        All restaurants
      </Link>

      <div className="restaurant-details-hero">
        <div className="restaurant-details-image">
          {restaurant.image ? (
            <img src={restaurant.image} alt={restaurant.name} />
          ) : (
            <div className="restaurant-details-image-placeholder">
              <Utensils size={42} />
              <span>Restaurant</span>
            </div>
          )}
        </div>

        <div className="restaurant-details-info">
          <div className="restaurant-details-status-row">
            <span
              className={`restaurant-details-status ${
                restaurant.isOpen ? "is-open" : "is-closed"
              }`}
            >
              <span />
              {restaurant.isOpen ? "Currently open" : "Currently closed"}
            </span>
          </div>

          <h1>{restaurant.name}</h1>

          {restaurant.description && (
            <p className="restaurant-details-description">
              {restaurant.description}
            </p>
          )}

          {cuisines.length > 0 && (
            <div className="restaurant-details-cuisines">
              {cuisines.map((cuisine) => (
                <span key={cuisine}>{cuisine}</span>
              ))}
            </div>
          )}

          <div className="restaurant-details-meta">
            {restaurant.rating != null && (
              <span>
                <Star size={16} fill="currentColor" />
                {Number(restaurant.rating).toFixed(1)} rating
              </span>
            )}

            <span>
              <Clock size={16} />
              {getDeliveryTime(restaurant.deliveryTime)}
            </span>

            {restaurant.address?.city && (
              <span>
                <MapPin size={16} />
                {restaurant.address.city}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="restaurant-menu-heading">
        <div>
          <p className="restaurant-menu-eyebrow">FRESHLY PREPARED</p>
          <h2>Explore the menu</h2>
          <p>
            Choose your favourite dishes and add them to your cart.
          </p>
        </div>
      </div>

      {notice && (
        <div
          ref={noticeRef}
          className={`restaurant-menu-notice ${
            notice.includes("added") ? "notice-success" : "notice-error"
          }`}
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="restaurant-menu-filters">
        <div className="restaurant-menu-search">
          <Search size={17} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search dishes..."
            aria-label="Search dishes"
          />
        </div>

        <label className="restaurant-menu-filter">
          <span>Food preference</span>
          <select
            value={vegType}
            onChange={(event) => setVegType(event.target.value)}
          >
            <option value="">All dishes</option>
            <option value="veg">Vegetarian</option>
            <option value="non-veg">Non-vegetarian</option>
          </select>
        </label>

        <label className="restaurant-menu-filter">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="name">Name</option>
            <option value="price_low">Price: low to high</option>
            <option value="price_high">Price: high to low</option>
            <option value="rating">Top rated</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className="restaurant-menu-loading">
          <span className="restaurant-details-loader" />
          <p>Updating menu...</p>
        </div>
      ) : error ? (
        <div className="restaurant-details-state restaurant-details-error">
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
      ) : dishes.length === 0 ? (
        <div className="restaurant-menu-empty">
          <div>
            <Utensils size={27} />
          </div>
          <h3>No dishes found</h3>
          <p>
            Try another search term or change your food preference.
          </p>
        </div>
      ) : (
        <div className="restaurant-menu-categories">
          {Object.entries(groupedDishes).map(
            ([category, categoryDishes]) => (
              <section
                className="restaurant-menu-category"
                key={category}
              >
                <div className="restaurant-menu-category-heading">
                  <h3>{category}</h3>
                  <span>
                    {categoryDishes.length}{" "}
                    {categoryDishes.length === 1 ? "dish" : "dishes"}
                  </span>
                </div>

                <div className="restaurant-menu-dishes">
                  {categoryDishes.map((dish) => (
                    <DishCard
                      key={dish._id}
                      dish={dish}
                      onAdd={handleAdd}
                      adding={addingDishId === String(dish._id)}
                    />
                  ))}
                </div>
              </section>
            )
          )}
        </div>
      )}

      {pagination?.total > 0 && (
        <p className="restaurant-menu-result-count">
          Showing {dishes.length} of {pagination.total} available dishes
        </p>
      )}

      <div className="restaurant-menu-bottom">
        <Link to="/cart" className="restaurant-cart-link">
          View cart
        </Link>
      </div>
    </section>
  );
}