
process.env.NODE_ENV = "test";

const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");
const Restaurant = require("../src/models/Restaurant");

jest.setTimeout(30000);

let mongoServer;

const restaurantFixtures = [
    {
        externalId: "R001",
        name: "Chaat Hub",
        description: "Indian street food restaurant",
        cuisine: ["North Indian", "Street Food"],
        address: { city: "Bengaluru" },
        location: {
            type: "Point",
            coordinates: [77.61355, 13.04221]
        },
        rating: 4.7,
        priceBand: 2,
        isOpen: true
    },
    {
        externalId: "R002",
        name: "South Spice",
        description: "Authentic South Indian food",
        cuisine: ["South Indian"],
        address: { city: "Chennai" },
        location: {
            type: "Point",
            coordinates: [80.2707, 13.0827]
        },
        rating: 4.2,
        priceBand: 1,
        isOpen: true
    },
    {
        externalId: "R003",
        name: "Royal Biryani",
        description: "Premium biryani restaurant",
        cuisine: ["Mughlai", "North Indian"],
        address: { city: "Mumbai" },
        location: {
            type: "Point",
            coordinates: [72.8777, 19.0760]
        },
        rating: 3.8,
        priceBand: 4,
        isOpen: false
    }
];

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();

    await mongoose.connect(mongoServer.getUri(), {
        runtimeAdapters: {
            os: require("node:os")
        }
    });

    await Restaurant.insertMany(restaurantFixtures);
}, 60000);


afterEach(async () => {
    // Restore fixtures after every test.
    await Restaurant.deleteMany({});

    await Restaurant.insertMany(restaurantFixtures);
});

afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }

    if (mongoServer) {
        await mongoServer.stop();
    }
});

describe("Restaurant Discovery API", () => {

    test("should retrieve all restaurants", async () => {
        const response = await request(app)
            .get("/api/restaurants")
            .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveLength(3);
        expect(response.body.pagination.total).toBe(3);
    });

    test("should filter restaurants by city", async () => {
        const response = await request(app)
            .get("/api/restaurants?city=Bengaluru")
            .expect(200);

        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].name).toBe("Chaat Hub");
    });

    test("should search restaurants by name", async () => {
        const response = await request(app)
            .get("/api/restaurants?search=Chaat")
            .expect(200);

        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].externalId).toBe("R001");
    });

    test("should filter restaurants by cuisine", async () => {
        const response = await request(app)
            .get("/api/restaurants?cuisine=South Indian")
            .expect(200);

        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].name).toBe("South Spice");
    });

    test("should filter restaurants by minimum rating", async () => {
        const response = await request(app)
            .get("/api/restaurants?minRating=4")
            .expect(200);

        expect(response.body.data).toHaveLength(2);

        response.body.data.forEach(restaurant => {
            expect(restaurant.rating).toBeGreaterThanOrEqual(4);
        });
    });

    test("should filter restaurants by maximum price band", async () => {
        const response = await request(app)
            .get("/api/restaurants?maxPriceBand=2")
            .expect(200);

        expect(response.body.data).toHaveLength(2);
    });

    test("should retrieve only open restaurants", async () => {
        const response = await request(app)
            .get("/api/restaurants?isOpen=true")
            .expect(200);

        expect(response.body.data).toHaveLength(2);

        response.body.data.forEach(restaurant => {
            expect(restaurant.isOpen).toBe(true);
        });
    });

    test("should sort restaurants by rating", async () => {
        const response = await request(app)
            .get("/api/restaurants?sort=rating")
            .expect(200);

        const ratings = response.body.data.map(
            restaurant => restaurant.rating
        );

        expect(ratings).toEqual([4.7, 4.2, 3.8]);
    });

    test("should paginate restaurant results", async () => {
        const response = await request(app)
            .get("/api/restaurants?page=1&limit=2")
            .expect(200);

        expect(response.body.data).toHaveLength(2);
        expect(response.body.pagination.total).toBe(3);
        expect(response.body.pagination.totalPages).toBe(2);
        expect(response.body.pagination.hasNextPage).toBe(true);
    });

    test("should retrieve restaurant details using external ID", async () => {
        const response = await request(app)
            .get("/api/restaurants/R001")
            .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.externalId).toBe("R001");
        expect(response.body.data.name).toBe("Chaat Hub");
    });

    test("should return 404 for nonexistent restaurant", async () => {
        const response = await request(app)
            .get("/api/restaurants/R999")
            .expect(404);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Restaurant not found");
    });

});
