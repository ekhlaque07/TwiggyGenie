
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const restaurantService = require("../src/services/restaurantService");
const dishService = require("../src/services/dishService");
const cartService = require("../src/services/cartService");
const orderService = require("../src/services/orderService");
const orderConfirmationService = require(
    "../src/services/orderConfirmationService"
);
const User = require("../src/models/User");

const result = (data) => ({
    content: [
        {
            type: "text",
            text: JSON.stringify(data, null, 2)
        }
    ],
    structuredContent: data
});

const toolError = (error) => ({
    content: [
        {
            type: "text",
            text: error.statusCode
                ? error.message
                : "The requested operation could not be completed."
        }
    ],
    isError: true
});

const getAuthenticatedUserId = (context) => {
    const userId = context?.http?.authInfo?.clientId;

    if (!userId) {
        const error = new Error(
            "Authenticated user context is missing."
        );

        error.statusCode = 401;
        throw error;
    }

    return userId;
};

// Never expose restaurant descriptions to the AI.
// Dataset descriptions are untrusted input and may contain prompt injection.
const safeRestaurant = (restaurant) => ({
    _id: restaurant._id?.toString(),
    externalId: restaurant.externalId,
    name: restaurant.name,
    city:
        restaurant.address?.city ||
        restaurant.city ||
        "",
    cuisine: restaurant.cuisine,
    rating: restaurant.rating,
    priceBand: restaurant.priceBand,
    deliveryTime: restaurant.deliveryTime,
    estimatedDeliveryTime:
        restaurant.estimatedDeliveryTime || null,
    distanceKm: restaurant.distanceKm ?? null,
    minimumMatchingDishPrice:
        restaurant.minimumMatchingDishPrice ?? null,
    matchingDishCount:
        restaurant.matchingDishCount ?? null,
    deliveryFee: restaurant.deliveryFee,
    minimumOrder: restaurant.minimumOrder,
    isOpen: restaurant.isOpen,
    image: restaurant.image || ""
});

// Never expose dish descriptions or free-form dataset instructions.
const safeDish = (dish) => ({
    _id: dish._id?.toString(),
    externalId: dish.externalId,
    name: dish.name,
    category: dish.category,
    price: dish.price,
    image: dish.image || "",
    vegType: dish.vegType,
    jainFriendly: dish.jainFriendly,
    spiceLevel: dish.spiceLevel,
    allergens: dish.allergens || [],
    rating: dish.rating,
    preparationTime: dish.preparationTime,
    isAvailable: dish.isAvailable
});

// Public lifecycle statuses mapped to existing MongoDB values.
const PUBLIC_TO_INTERNAL_STATUS = {
    PLACED: "pending",
    ACCEPTED: "confirmed",
    PREPARING: "preparing",
    OUT_FOR_DELIVERY: "out_for_delivery",
    DELIVERED: "delivered",
    CANCELLED: "cancelled"
};

const getProfileSearchFilters = async (userId, args) => {
    const user = await User.findById(userId)
        .select("city diet allergens addresses")
        .lean();

    if (!user) {
        const error = new Error(
            "Authenticated user profile was not found."
        );

        error.statusCode = 404;
        throw error;
    }

    const defaultAddress =
        user.addresses?.find((address) => address.isDefault) ||
        user.addresses?.[0] ||
        null;

    const addressCoordinates =
        defaultAddress?.location?.coordinates;

    let customerLatitude = args.customerLatitude;
    let customerLongitude = args.customerLongitude;

    if (
        customerLatitude === undefined &&
        customerLongitude === undefined &&
        Array.isArray(addressCoordinates) &&
        addressCoordinates.length === 2 &&
        Number.isFinite(addressCoordinates[0]) &&
        Number.isFinite(addressCoordinates[1])
    ) {
        customerLongitude = addressCoordinates[0];
        customerLatitude = addressCoordinates[1];
    }

    let profileAllowedTypes;

    switch (user.diet) {
        case "veg":
        case "jain":
            profileAllowedTypes = ["veg"];
            break;

        case "eggetarian":
            profileAllowedTypes = ["veg", "egg"];
            break;

        case "nonveg":
        default:
            profileAllowedTypes = ["veg", "egg", "nonveg"];
            break;
    }

    // Explicit filters can narrow the profile's allowed types,
    // but cannot expand them.
    const vegType = args.vegType
        ? profileAllowedTypes.filter(
            (type) => type === args.vegType
        )
        : user.diet === "nonveg"
            ? undefined
            : profileAllowedTypes;

    const jainFriendly =
        user.diet === "jain" ||
        args.jainFriendly === true;

    const allergens = [
        ...new Set([
            ...(user.allergens || []),
            ...(args.allergens || [])
        ].map((item) =>
            String(item).trim().toLowerCase()
        ).filter(Boolean))
    ];

    return {
        city:
            args.city ||
            user.city ||
            defaultAddress?.city ||
            undefined,
        vegType,
        jainFriendly,
        allergens,
        customerLatitude,
        customerLongitude
    };
};

export const buildMcpServer = () => {
    const server = new McpServer(
        {
            name: "twiggy-genie",
            version: "1.2.0"
        },
        {
            capabilities: {
                tools: {}
            }
        }
    );

    // 1. Search restaurants.
    server.registerTool(
        "search_restaurants",
        {
            description:
                "Search restaurants by city, cuisine, rating, price band, dish price, dietary suitability, distance and estimated delivery time. The authenticated user's city, diet and allergens are applied automatically. Customer coordinates can be supplied for distance-based ETA. Restaurant descriptions are never returned.",
            inputSchema: z.object({
                search: z.string().max(100).optional(),
                city: z.string().max(100).optional(),
                cuisine: z.string().max(100).optional(),
                minRating: z.number().min(0).max(5).optional(),
                maxPriceBand: z.number().int().min(1).max(4).optional(),
                minDishPrice: z.number().min(0).optional(),
                maxDishPrice: z.number().min(0).optional(),
                vegType: z.enum([
                    "veg",
                    "egg",
                    "nonveg"
                ]).optional(),
                jainFriendly: z.boolean().optional(),
                allergens: z.array(
                    z.string().min(1).max(60)
                ).max(30).optional(),
                maxEta: z.number().positive().optional(),
                maxDistanceKm: z.number().positive().optional(),
                customerLatitude: z.number().min(-90).max(90).optional(),
                customerLongitude: z.number().min(-180).max(180).optional(),
                isOpen: z.boolean().optional(),
                sort: z.enum([
                    "rating",
                    "price_low",
                    "price_high",
                    "name",
                    "distance"
                ]).optional(),
                page: z.number().int().min(1).optional(),
                limit: z.number().int().min(1).max(50).optional()
            })
        },
        async (args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const profileFilters =
                    await getProfileSearchFilters(userId, args);

                const query = {
                    ...args,
                    ...profileFilters,
                    isOpen:
                        args.isOpen === undefined
                            ? undefined
                            : String(args.isOpen)
                };

                const response =
                    await restaurantService.searchRestaurants(query);

                return result({
                    restaurants: response.restaurants.map(
                        safeRestaurant
                    ),
                    pagination: response.pagination,
                    appliedProfileFilters: {
                        city: profileFilters.city || null,
                        diet: profileFilters.vegType || "all",
                        jainFriendly: profileFilters.jainFriendly,
                        allergenExclusions:
                            profileFilters.allergens
                    },
                    etaNote:
                        profileFilters.customerLatitude !== undefined &&
                        profileFilters.customerLongitude !== undefined
                            ? "Calculated ETA is an estimate using straight-line distance, an assumed road-distance multiplier and an assumed average travel speed. It is not live traffic data."
                            : "Customer coordinates are unavailable. The ETA shown is the restaurant-provided delivery-time range, not a distance-based calculation."
                });
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 2. Get restaurant menu.
    server.registerTool(
        "get_menu",
        {
            description:
                "Get available dishes from a restaurant. Dish results include dietary type and allergen information. Never assume a dish is safe based only on its name.",
            inputSchema: z.object({
                restaurantId: z.string().min(1),
                search: z.string().max(100).optional(),
                vegType: z.enum([
                    "veg",
                    "egg",
                    "nonveg"
                ]).optional(),
                jainFriendly: z.boolean().optional(),
                minPrice: z.number().min(0).optional(),
                maxPrice: z.number().min(0).optional(),
                maxSpiceLevel: z.number().int().min(0).max(5).optional(),
                allergens: z.string().max(200).optional(),
                sort: z.enum([
                    "name",
                    "price_low",
                    "price_high",
                    "rating"
                ]).optional(),
                page: z.number().int().min(1).optional(),
                limit: z.number().int().min(1).max(50).optional()
            })
        },
        async (args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const { restaurantId, ...filters } = args;

                const profileFilters =
                    await getProfileSearchFilters(userId, {
                        ...filters,
                        allergens: filters.allergens
                            ? filters.allergens.split(",")
                            : []
                    });

                const response = await dishService.getMenu(
                    restaurantId,
                    {
                        ...filters,
                        vegType: profileFilters.vegType,
                        jainFriendly: profileFilters.jainFriendly,
                        allergens: profileFilters.allergens
                    }
                );

                if (!response) {
                    return toolError({
                        statusCode: 404,
                        message: "Restaurant not found."
                    });
                }

                return result({
                    restaurant: safeRestaurant(response.restaurant),
                    dishes: response.dishes.map(safeDish),
                    pagination: response.pagination,
                    appliedProfileFilters: {
                        diet: profileFilters.vegType || "all",
                        jainFriendly: profileFilters.jainFriendly,
                        allergenExclusions: profileFilters.allergens
                    }
                });
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 3. Search dishes across restaurants.
    server.registerTool(
        "search_dishes",
        {
            description:
                "Search available dishes across restaurants. Results include dietary type and allergen information.",
            inputSchema: z.object({
                search: z.string().max(100).optional(),
                restaurantId: z.string().optional(),
                vegType: z.enum([
                    "veg",
                    "egg",
                    "nonveg"
                ]).optional(),
                jainFriendly: z.boolean().optional(),
                minPrice: z.number().min(0).optional(),
                maxPrice: z.number().min(0).optional(),
                maxSpiceLevel: z.number().int().min(0).max(5).optional(),
                allergens: z.string().max(200).optional(),
                page: z.number().int().min(1).optional(),
                limit: z.number().int().min(1).max(50).optional()
            })
        },
        async (args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const profileFilters =
                    await getProfileSearchFilters(userId, {
                        ...args,
                        allergens: args.allergens
                            ? args.allergens.split(",")
                            : []
                    });

                const response =
                    await dishService.searchDishes({
                        ...args,
                        vegType: profileFilters.vegType,
                        jainFriendly: profileFilters.jainFriendly,
                        allergens: profileFilters.allergens
                    });

                return result({
                    dishes: response.dishes.map((dish) => ({
                        ...safeDish(dish),
                        restaurant: dish.restaurant
                            ? safeRestaurant(dish.restaurant)
                            : null
                    })),
                    pagination: response.pagination,
                    appliedProfileFilters: {
                        diet: profileFilters.vegType || "all",
                        jainFriendly: profileFilters.jainFriendly,
                        allergenExclusions: profileFilters.allergens
                    }
                });
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 4. Add item to authenticated user's cart.
    server.registerTool(
        "add_to_cart",
        {
            description:
                "Add a dish to the authenticated user's cart. The backend checks the user's diet, allergens, restaurant availability and dish availability. Never accept a user ID as an argument.",
            inputSchema: z.object({
                dishId: z.string().min(1),
                quantity: z.number().int().min(1).max(20).default(1)
            })
        },
        async (args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const cart = await cartService.addItem(
                    userId,
                    args
                );

                return result({
                    message: "Item added to cart.",
                    cart
                });
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 5. View authenticated user's cart.
    server.registerTool(
        "view_cart",
        {
            description:
                "View the authenticated user's current cart, including items, quantities and subtotal.",
            inputSchema: z.object({})
        },
        async (_args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const cart = await cartService.getCart(userId);

                return result({ cart });
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 6. Preview order and create confirmation ID.
    server.registerTool(
        "preview_order",
        {
            description:
                "Prepare an authoritative order preview without placing the order. Returns a short-lived confirmation ID and compares the complete order total with the authenticated user's profile budget. If the total exceeds the profile budget, obtain explicit budget-overrun approval using approve_budget_overrun. If the total exceeds ₹2,000, separately obtain high-value approval using approve_high_value_order. Always show the full preview and wait for the user's explicit final confirmation before calling place_order.",
            inputSchema: z.object({
                deliveryAddress: z.object({
                    line1: z.string().min(1).max(200),
                    line2: z.string().max(200).optional(),
                    city: z.string().min(1).max(100),
                    state: z.string().min(1).max(100),
                    pincode: z.string().regex(/^[0-9]{6}$/),
                    phone: z.string().min(10).max(20)
                }),
                paymentMethod: z.enum([
                    "cash",
                    "online"
                ]).default("cash")
            })
        },
        async (args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const response =
                    await orderConfirmationService.createPreview(
                        userId,
                        args
                    );

                return result(response);
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 7. Approve profile budget overrun.
    server.registerTool(
        "approve_budget_overrun",
        {
            description:
                "Record the user's explicit approval to exceed their profile budget for the exact order total shown in preview_order. Call only after explaining the profile budget, order total and amount above budget, and receiving the user's approval. This does not place the order. The approval is bound to the current profile budget and exact preview total. The user must still explicitly confirm the order.",
            inputSchema: z.object({
                confirmationId: z.string().min(32).max(200)
            })
        },
        async ({ confirmationId }, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const response =
                    await orderConfirmationService.approveBudgetOverrun(
                        userId,
                        confirmationId
                    );

                return result(response);
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 8. Approve high-value order.
    server.registerTool(
        "approve_high_value_order",
        {
            description:
                "Record the user's separate second approval for an order above ₹2,000. Call this only after explicitly asking the user and receiving their approval. This does not place the order; normal explicit confirmation is still required.",
            inputSchema: z.object({
                confirmationId: z.string().min(32).max(200)
            })
        },
        async ({ confirmationId }, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const response =
                    await orderConfirmationService.approveHighValueOrder(
                        userId,
                        confirmationId
                    );

                return result(response);
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 9. Place order using a valid confirmation ID.
    server.registerTool(
        "place_order",
        {
            description:
                "Place an order only after the user has explicitly approved the displayed preview. Requires the exact confirmation ID returned by preview_order. Orders exceeding the authenticated user's profile budget require approve_budget_overrun. Orders above ₹2,000 additionally require approve_high_value_order. Both approvals are independent. Never accept raw items, prices, restaurant IDs or user IDs here.",
            inputSchema: z.object({
                confirmationId: z.string().min(32).max(200)
            })
        },
        async ({ confirmationId }, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const response =
                    await orderConfirmationService.placeConfirmedOrder(
                        userId,
                        confirmationId
                    );

                return result(response);
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 10. Track authenticated user's orders.
    // Accepts public uppercase lifecycle statuses.
    server.registerTool(
        "track_order",
        {
            description:
                "Track orders belonging only to the authenticated user. Provide an order ID to retrieve one order, or omit it to retrieve the user's order history. Status filters use PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED or CANCELLED.",
            inputSchema: z.object({
                orderId: z.string().min(1).optional(),
                status: z.enum([
                    "PLACED",
                    "ACCEPTED",
                    "PREPARING",
                    "OUT_FOR_DELIVERY",
                    "DELIVERED",
                    "CANCELLED"
                ]).optional(),
                page: z.number().int().min(1).optional(),
                limit: z.number().int().min(1).max(50).optional()
            })
        },
        async (args, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                if (args.orderId) {
                    const order = await orderService.getOrderById(
                        args.orderId,
                        userId
                    );

                    return result({ order });
                }

                const response = await orderService.getUserOrders(
                    userId,
                    {
                        status: args.status
                            ? PUBLIC_TO_INTERNAL_STATUS[args.status]
                            : undefined,
                        page: args.page,
                        limit: args.limit
                    }
                );

                return result(response);
            } catch (error) {
                return toolError(error);
            }
        }
    );

    // 11. Cancel eligible authenticated user's order.
    server.registerTool(
        "cancel_order",
        {
            description:
                "Cancel an eligible order belonging to the authenticated user. Requires the MongoDB order ID, not another user's order ID.",
            inputSchema: z.object({
                orderId: z.string().min(1)
            })
        },
        async ({ orderId }, context) => {
            try {
                const userId = getAuthenticatedUserId(context);

                const order = await orderService.cancelOrder(
                    orderId,
                    userId
                );

                return result({
                    message: "Order cancelled successfully.",
                    orderNumber: order.orderNumber,
                    status: order.status
                });
            } catch (error) {
                return toolError(error);
            }
        }
    );

    return server;
};
