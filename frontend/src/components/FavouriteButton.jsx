
import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import api from "../api/axios";
import "./FavouriteButton.css";

let favouritesCache = null;
let favouritesRequest = null;
const listeners = new Set();

const notifyListeners = () => {
  listeners.forEach((listener) => listener(new Set(favouritesCache || [])));
};

const loadFavourites = async (force = false) => {
  if (force) {
    favouritesCache = null;
    favouritesRequest = null;
  }

  if (favouritesCache) return favouritesCache;

  if (!favouritesRequest) {
    favouritesRequest = api
      .get("/dishes/favourites")
      .then((response) => {
        favouritesCache = new Set(
          (response.data?.data || [])
            .filter(Boolean)
            .map((dish) => String(dish._id))
        );
        return favouritesCache;
      })
      .catch((error) => {
        favouritesRequest = null;
        throw error;
      });
  }

  return favouritesRequest;
};

export const invalidateFavouritesCache = () => {
  favouritesCache = null;
  favouritesRequest = null;
  notifyListeners();
};

export default function FavouriteButton({ dishId, className = "" }) {
  const [isFavourite, setIsFavourite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const update = (ids) => {
      if (active) setIsFavourite(ids.has(String(dishId)));
    };

    listeners.add(update);

    loadFavourites()
      .then(update)
      .catch(() => {
        if (active) setError("Unable to load saved dishes.");
      });

    return () => {
      active = false;
      listeners.delete(update);
    };
  }, [dishId]);

  const toggleFavourite = async () => {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      if (isFavourite) {
        await api.delete(
          `/dishes/favourites/${encodeURIComponent(dishId)}`
        );

        favouritesCache?.delete(String(dishId));
      } else {
        await api.post(
          `/dishes/favourites/${encodeURIComponent(dishId)}`
        );

        if (!favouritesCache) {
          favouritesCache = await loadFavourites();
        }

        favouritesCache.add(String(dishId));
      }

      setIsFavourite(!isFavourite);
      notifyListeners();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update favourites."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      className={`favourite-toggle ${className} ${
        isFavourite ? "is-favourite" : ""
      }`}
      onClick={toggleFavourite}
      disabled={loading}
      aria-label={
        isFavourite ? "Remove from favourites" : "Add to favourites"
      }
      aria-pressed={isFavourite}
      title={
        error ||
        (isFavourite ? "Remove from favourites" : "Add to favourites")
      }
    >
      <Heart
        size={18}
        fill={isFavourite ? "currentColor" : "none"}
      />
    </button>
  );
}
