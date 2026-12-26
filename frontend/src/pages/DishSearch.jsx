import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Plus, Star, SlidersHorizontal } from "lucide-react";

import api from "../api/axios";
import { useCart } from "../context/CartContext";
import "./DishSearch.css";
import FavouriteButton from "../components/FavouriteButton";

const formatPrice = (price) => `₹${Number(price || 0).toLocaleString("en-IN")}`;

export default function DishSearch() {
  const { addItem, cartNotice } = useCart();

  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [addingDishId, setAddingDishId] = useState(null);

  const [search, setSearch] = useState("");
  const [vegType, setVegType] = useState("");
  const [restaurantId, setRestaurantId] = useState("");
  const [jainFriendly, setJainFriendly] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxSpiceLevel, setMaxSpiceLevel] = useState("");

  useEffect(() => {
    let active = true;

    const delay = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const response = await api.get("/dishes", {
          params: {
            search: search || undefined,
            restaurantId: restaurantId || undefined,
            vegType: vegType || undefined,
            jainFriendly: jainFriendly || undefined,
            minPrice: minPrice || undefined,
            maxPrice: maxPrice || undefined,
            maxSpiceLevel: maxSpiceLevel || undefined,
            page: 1,
            limit: 50,
          },
        });

        if (!active) return;
        setDishes(response.data.data || []);
      } catch (err) {
        if (!active) return;

        setError(
          err.response?.data?.message ||
            "Unable to search dishes. Please try again.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(delay);
    };
  }, [
    search,
    restaurantId,
    vegType,
    jainFriendly,
    minPrice,
    maxPrice,
    maxSpiceLevel,
  ]);

  const handleAdd = async (dish) => {
    if (!dish.restaurant?._id) {
      setNotice("Restaurant information is unavailable for this dish.");
      return;
    }

    if (addingDishId) return;

    setAddingDishId(String(dish._id));
    setNotice("");

    try {
      const success = await addItem(dish, dish.restaurant);

      if (success) {
        setNotice(`${dish.name} added to your cart.`);
      } else {
        setNotice(
          cartNotice || "Your cart could not be updated. Please try again.",
        );
      }
    } catch (err) {
      setNotice(
        err.response?.data?.message ||
          err.message ||
          "Unable to add this dish to your cart.",
      );
    } finally {
      setAddingDishId(null);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setRestaurantId("");
    setVegType("");
    setJainFriendly("");
    setMinPrice("");
    setMaxPrice("");
    setMaxSpiceLevel("");
  };

  return (
    <section className="dish-search-page">
      <div className="dish-search-heading">
        <div>
          <span className="dish-search-eyebrow">FIND YOUR FAVOURITE</span>
          <h1>Discover Dishes</h1>
          <p>Search delicious dishes across available restaurants.</p>
        </div>
      </div>

      <div className="dish-search-box app-card">
        <Search size={21} />
        <input
          type="search"
          placeholder="Search by dish name or description..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <div className="dish-search-content">
        <aside className="dish-filter-panel app-card">
          <div className="dish-filter-heading">
            <SlidersHorizontal size={18} />
            <h2>Filters</h2>
          </div>

          <div className="dish-filter-group">
            <label htmlFor="dish-restaurant">Restaurant ID</label>
            <input
              id="dish-restaurant"
              value={restaurantId}
              onChange={(event) => setRestaurantId(event.target.value)}
              placeholder="Enter restaurant ID"
            />
            <small>Use a restaurant ID from your dataset.</small>
          </div>

          <div className="dish-filter-group">
            <label htmlFor="dish-type">Food preference</label>
            <select
              id="dish-type"
              value={vegType}
              onChange={(event) => setVegType(event.target.value)}
            >
              <option value="">All food types</option>
              <option value="veg">Vegetarian</option>
              <option value="egg">Contains egg</option>
              <option value="nonveg">Non-vegetarian</option>
            </select>
          </div>

          <div className="dish-filter-group">
            <label htmlFor="dish-jain">Jain friendly</label>
            <select
              id="dish-jain"
              value={jainFriendly}
              onChange={(event) => setJainFriendly(event.target.value)}
            >
              <option value="">All dishes</option>
              <option value="true">Jain friendly only</option>
              <option value="false">Not Jain friendly</option>
            </select>
          </div>

          <div className="dish-filter-group">
            <label>Price range</label>
            <div className="dish-price-inputs">
              <input
                type="number"
                min="0"
                placeholder="Min ₹"
                value={minPrice}
                onChange={(event) => setMinPrice(event.target.value)}
              />
              <input
                type="number"
                min="0"
                placeholder="Max ₹"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
              />
            </div>
          </div>

          <div className="dish-filter-group">
            <label htmlFor="dish-spice">Maximum spice level</label>
            <select
              id="dish-spice"
              value={maxSpiceLevel}
              onChange={(event) => setMaxSpiceLevel(event.target.value)}
            >
              <option value="">Any spice level</option>
              <option value="0">0 - No spice</option>
              <option value="1">1 - Very mild</option>
              <option value="2">2 - Mild</option>
              <option value="3">3 - Medium</option>
              <option value="4">4 - Hot</option>
              <option value="5">5 - Very hot</option>
            </select>
          </div>

          <button
            type="button"
            className="dish-reset-button"
            onClick={resetFilters}
          >
            Reset filters
          </button>
        </aside>

        <div className="dish-results">
          <div className="dish-results-heading">
            <h2>Available dishes</h2>
            <span>{dishes.length} results</span>
          </div>

          {notice && (
            <div className="dish-search-notice" role="status">
              {notice}
            </div>
          )}

          {error && (
            <div className="dish-search-error" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            <div className="dish-search-state">Searching dishes...</div>
          ) : dishes.length === 0 ? (
            <div className="dish-search-state app-card">
              <h3>No dishes found</h3>
              <p>Try changing your search or filters.</p>
            </div>
          ) : (
            <div className="dish-results-grid">
              {dishes.map((dish) => (
                <article className="dish-result-card app-card" key={dish._id}>
                  <div className="dish-result-image">
                    {dish.image ? (
                      <img src={dish.image} alt={dish.name} />
                    ) : (
                      <span>🍽️</span>
                    )}

                    <FavouriteButton
                      dishId={dish._id}
                      className="dish-favourite-button"
                    />

                    <span className={`dish-result-type ${dish.vegType}`} />
                  </div>

                  <div className="dish-result-details">
                    <div className="dish-result-title-row">
                      <h3>{dish.name}</h3>

                      {dish.rating != null && (
                        <span className="dish-result-rating">
                          <Star size={13} />
                          {dish.rating}
                        </span>
                      )}
                    </div>

                    <p className="dish-result-description">
                      {dish.description || "Explore this restaurant favourite."}
                    </p>

                    <div className="dish-result-restaurant">
                      {dish.restaurant ? (
                        <>
                          <span>{dish.restaurant.name}</span>
                          {dish.restaurant.address?.city && (
                            <span> · {dish.restaurant.address.city}</span>
                          )}
                        </>
                      ) : (
                        "Restaurant details unavailable"
                      )}
                    </div>

                    <div className="dish-result-tags">
                      {dish.jainFriendly && <span>Jain friendly</span>}
                      {dish.spiceLevel > 0 && (
                        <span>Spice {dish.spiceLevel}/5</span>
                      )}
                    </div>

                    <div className="dish-result-footer">
                      <strong>{formatPrice(dish.price)}</strong>

                      <button
                        type="button"
                        className="dish-result-add"
                        onClick={() => handleAdd(dish)}
                        disabled={
                          !dish.restaurant?._id || addingDishId !== null
                        }
                      >
                        <Plus size={16} />
                        {addingDishId === String(dish._id)
                          ? "Adding..."
                          : "Add"}
                      </button>
                    </div>

                    {dish.restaurant?.externalId && (
                      <Link
                        className="dish-restaurant-link"
                        to={`/restaurants/${dish.restaurant.externalId}`}
                      >
                        View restaurant menu
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
