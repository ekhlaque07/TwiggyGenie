process.env.NODE_ENV = "test";

const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");

const Restaurant = require("../src/models/Restaurant");
const Dish = require("../src/models/Dish");

jest.setTimeout(30000);

let mongoServer;
let restaurantOne;
let restaurantTwo;

const restaurantFixtures = [
  {
    externalId: "R001",
    name: "Chaat Hub",
    cuisine: ["North Indian"],
    address: { city: "Bengaluru" },
    location: {
      type: "Point",
      coordinates: [77.61355, 13.04221],
    },
    rating: 4.7,
    isOpen: true,
  },
  {
    externalId: "R002",
    name: "South Spice",
    cuisine: ["South Indian"],
    address: { city: "Chennai" },
    location: {
      type: "Point",
      coordinates: [80.2707, 13.0827],
    },
    rating: 4.2,
    isOpen: true,
  },
];

const createDishFixtures = () => [
  {
    externalId: "D0001",
    restaurantExternalId: "R001",
    restaurant: restaurantOne._id,
    name: "Paneer Tikka",
    price: 180,
    vegType: "veg",
    isVegetarian: true,
    jainFriendly: true,
    spiceLevel: 2,
    allergens: ["dairy"],
    preparationTime: 15,
    rating: 4.5,
    isAvailable: true,
  },
  {
    externalId: "D0002",
    restaurantExternalId: "R001",
    restaurant: restaurantOne._id,
    name: "Chicken Biryani",
    price: 250,
    vegType: "nonveg",
    isVegetarian: false,
    jainFriendly: false,
    spiceLevel: 5,
    allergens: [],
    preparationTime: 25,
    rating: 4.8,
    isAvailable: true,
  },
  {
    externalId: "D0003",
    restaurantExternalId: "R001",
    restaurant: restaurantOne._id,
    name: "Veg Pulao",
    price: 150,
    vegType: "veg",
    isVegetarian: true,
    jainFriendly: false,
    spiceLevel: 1,
    allergens: [],
    preparationTime: 12,
    rating: 4.1,
    isAvailable: true,
  },
  {
    externalId: "D0004",
    restaurantExternalId: "R001",
    restaurant: restaurantOne._id,
    name: "Egg Roll",
    price: 120,
    vegType: "egg",
    isVegetarian: false,
    jainFriendly: false,
    spiceLevel: 3,
    allergens: ["gluten", "egg"],
    preparationTime: 10,
    rating: 4.0,
    isAvailable: true,
  },
  {
    externalId: "D0005",
    restaurantExternalId: "R002",
    restaurant: restaurantTwo._id,
    name: "Masala Dosa",
    price: 100,
    vegType: "veg",
    isVegetarian: true,
    jainFriendly: true,
    spiceLevel: 1,
    allergens: ["dairy"],
    preparationTime: 10,
    rating: 4.6,
    isAvailable: true,
  },
  {
    externalId: "D0006",
    restaurantExternalId: "R001",
    restaurant: restaurantOne._id,
    name: "Unavailable Special",
    price: 300,
    vegType: "veg",
    isVegetarian: true,
    jainFriendly: false,
    spiceLevel: 2,
    allergens: [],
    preparationTime: 20,
    rating: 4.0,
    isAvailable: false,
  },
];

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();

  await mongoose.connect(mongoServer.getUri(), {
    runtimeAdapters: {
      os: require("node:os"),
    },
  });

  const restaurants = await Restaurant.insertMany(restaurantFixtures);

  restaurantOne = restaurants[0];
  restaurantTwo = restaurants[1];

  await Dish.insertMany(createDishFixtures());
}, 60000);

afterEach(async () => {
  await Dish.deleteMany({});
  await Restaurant.deleteMany({});

  const restaurants = await Restaurant.insertMany(restaurantFixtures);

  restaurantOne = restaurants[0];
  restaurantTwo = restaurants[1];

  await Dish.insertMany(createDishFixtures());
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe("Dish and Restaurant Menu API", () => {
  test("should retrieve the complete restaurant menu", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu")
      .expect(200);

    expect(response.body.success).toBe(true);

    // Only available dishes should appear in the menu.
    expect(response.body.data).toHaveLength(4);

    expect(response.body.restaurant.externalId).toBe("R001");

    response.body.data.forEach((dish) => {
      expect(dish.isAvailable).toBe(true);
    });
  });

  test("should filter vegetarian dishes", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu?vegType=veg")
      .expect(200);

    expect(response.body.data).toHaveLength(2);

    response.body.data.forEach((dish) => {
      expect(dish.vegType).toBe("veg");
    });
  });

  test("should filter Jain-friendly dishes", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu?jainFriendly=true")
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].externalId).toBe("D0001");
  });

  test("should filter dishes by maximum price", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu?maxPrice=200")
      .expect(200);

    expect(response.body.data).toHaveLength(3);

    response.body.data.forEach((dish) => {
      expect(dish.price).toBeLessThanOrEqual(200);
    });
  });

  test("should filter dishes by maximum spice level", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu?maxSpiceLevel=2")
      .expect(200);

    expect(response.body.data).toHaveLength(2);

    response.body.data.forEach((dish) => {
      expect(dish.spiceLevel).toBeLessThanOrEqual(2);
    });
  });

  test("should exclude dishes containing specified allergens", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu?allergens=dairy")
      .expect(200);

    expect(response.body.data).toHaveLength(3);

    response.body.data.forEach((dish) => {
      expect(dish.allergens).not.toContain("dairy");
    });
  });

  test("should search dishes by name", async () => {
    const response = await request(app)
      .get("/api/restaurants/R001/menu?search=Paneer")
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].name).toBe("Paneer Tikka");
  });

  test("should retrieve dishes from all restaurants", async () => {
    const response = await request(app).get("/api/dishes").expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveLength(5);
  });

  test("should filter global dishes by restaurant ID", async () => {
    const response = await request(app)
      .get("/api/dishes?restaurantId=R002")
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].externalId).toBe("D0005");
  });

  test("should populate restaurant details in dish results", async () => {
    const response = await request(app)
      .get("/api/dishes?restaurantId=R001")
      .expect(200);

    expect(response.body.data[0].restaurant).toBeDefined();

    expect(response.body.data[0].restaurant.externalId).toBe("R001");
  });

  test("should retrieve a dish by external ID", async () => {
    const response = await request(app).get("/api/dishes/D0001").expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.name).toBe("Paneer Tikka");

    expect(response.body.data.restaurant.externalId).toBe("R001");
  });

  test("should return 404 for nonexistent dishes", async () => {
    const response = await request(app).get("/api/dishes/D9999").expect(404);

    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Dish not found");
  });

  test("should return 404 for nonexistent restaurant menu", async () => {
    const response = await request(app)
      .get("/api/restaurants/R999/menu")
      .expect(404);

    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Restaurant not found");
  });

  test("should return an empty result for an unknown restaurant dish filter", async () => {
    const response = await request(app)
      .get("/api/dishes?restaurantId=R999")
      .expect(200);

    expect(response.body.data).toHaveLength(0);
    expect(response.body.pagination.total).toBe(0);
  });
});
