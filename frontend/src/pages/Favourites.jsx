import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, ShoppingCart, Trash2, Utensils, Star } from "lucide-react";

import api from "../api/axios";
import { useCart } from "../context/CartContext";
import "./Favourites.css";

const formatPrice = (price) =>
  `₹${Number(price || 0).toLocaleString("en-IN")}`;

export default function Favourites() {
  const { addItem } = useCart();

  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removingId, setRemovingId] = useState(null);
  const [addingId, setAddingId] = useState(null);

  const fetchFavourites = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/dishes/favourites");

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to load favourites."
        );
      }

      setDishes(
        Array.isArray(response.data.data) ? response.data.data : []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load your favourites."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFavourites();
  }, []);

  const handleRemove = async (dishId) => {
    setRemovingId(String(dishId));
    setNotice("");
    setError("");

    try {
      await api.delete(
        `/dishes/favourites/${encodeURIComponent(dishId)}`
      );

      setDishes((current) =>
        current.filter((dish) => String(dish._id) !== String(dishId))
      );

      setNotice("Dish removed from your favourites.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to remove this dish. Please try again."
      );
    } finally {
      setRemovingId(null);
    }
  };

  const handleAddToCart = async (dish) => {
    if (!dish.restaurant?._id) {
      setError("Restaurant information is unavailable for this dish.");
      return;
    }

    setAddingId(String(dish._id));
    setNotice("");
    setError("");

    try {
      const success = await addItem(dish, dish.restaurant);

      if (success) {
        setNotice(`${dish.name} added to your cart.`);
      } else {
        setError("Unable to add this dish to your cart.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to add this dish to your cart."
      );
    } finally {
      setAddingId(null);
    }
  };

  return (
    <section className="favourites-page">
      <div className="favourites-heading">
        <div>
          <span className="favourites-eyebrow">YOUR PERSONAL COLLECTION</span>
          <h1>My Favourites</h1>
          <p>Your saved dishes, all in one place.</p>
        </div>

        <div className="favourites-heading-icon">
          <Heart size={25} fill="currentColor" />
        </div>
      </div>

      {notice && (
        <div className="favourites-notice success" role="status">
          {notice}
        </div>
      )}

      {error && (
        <div className="favourites-notice error" role="alert">
          {error}
          <button type="button" onClick={fetchFavourites}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="favourites-state">
          <span className="favourites-loader" />
          <p>Loading your favourites...</p>
        </div>
      ) : dishes.length === 0 ? (
        <div className="favourites-empty app-card">
          <div className="favourites-empty-icon">
            <Heart size={32} />
          </div>
          <h2>No favourites yet</h2>
          <p>
            Save dishes you love by tapping the heart icon on a dish.
            They will appear here.
          </p>
          <Link to="/dishes" className="favourites-browse-link">
            <Utensils size={17} />
            Explore dishes
          </Link>
        </div>
      ) : (
        <>
          <div className="favourites-results-heading">
            <h2>Saved dishes</h2>
            <span>
              {dishes.length} {dishes.length === 1 ? "dish" : "dishes"}
            </span>
          </div>

          <div className="favourites-grid">
            {dishes.map((dish) => (
              <article
                className="favourite-card app-card"
                key={dish._id}
              >
                <div className="favourite-card-image">
                  {dish.image ? (
                    <img src={dish.image} alt={dish.name} loading="lazy" />
                  ) : (
                    <div className="favourite-image-placeholder">
                      <Utensils size={30} />
                    </div>
                  )}

                  <button
                    type="button"
                    className="favourite-remove-button"
                    onClick={() => handleRemove(dish._id)}
                    disabled={removingId === String(dish._id)}
                    aria-label={`Remove ${dish.name} from favourites`}
                    title="Remove from favourites"
                  >
                    <Heart size={18} fill="currentColor" />
                  </button>
                </div>

                <div className="favourite-card-content">
                  <div className="favourite-card-title">
                    <h3>{dish.name}</h3>

                    {dish.rating != null && (
                      <span>
                        <Star size={13} fill="currentColor" />
                        {Number(dish.rating).toFixed(1)}
                      </span>
                    )}
                  </div>

                  <p className="favourite-card-description">
                    {dish.description ||
                      "A delicious dish from your saved collection."}
                  </p>

                  <p className="favourite-card-restaurant">
                    {dish.restaurant?.name || "Restaurant unavailable"}
                    {dish.restaurant?.address?.city
                      ? ` · ${dish.restaurant.address.city}`
                      : ""}
                  </p>

                  <div className="favourite-card-footer">
                    <strong>{formatPrice(dish.price)}</strong>

                    <button
                      type="button"
                      className="favourite-add-button"
                      onClick={() => handleAddToCart(dish)}
                      disabled={
                        !dish.restaurant?._id ||
                        addingId !== null
                      }
                    >
                      <ShoppingCart size={15} />
                      {addingId === String(dish._id)
                        ? "Adding..."
                        : "Add"}
                    </button>
                  </div>

                  {dish.restaurant?.externalId && (
                    <Link
                      to={`/restaurants/${dish.restaurant.externalId}`}
                      className="favourite-menu-link"
                    >
                      View restaurant menu
                    </Link>
                  )}

                  {removingId === String(dish._id) && (
                    <small>Removing...</small>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}