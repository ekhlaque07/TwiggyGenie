const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

jest.setTimeout(60000);

let mongoServer;
let app;

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret_that_is_long_and_random_123456789";
process.env.JWT_EXPIRES_IN = "1d";
process.env.FRONTEND_URL = "http://localhost:5173";

const User = require("../src/models/User");

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();

  await mongoose.connect(mongoServer.getUri(), {
    runtimeAdapters: {
      os: require("node:os"),
    },
  });

  app = require("../src/app");
}, 60000);

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  } finally {
    if (mongoServer) {
      await mongoServer.stop();
    }
  }
}, 60000);

describe("Twiggy Genie Authentication API", () => {
  const validUser = {
    name: "Test User",
    email: "test@example.com",
    password: "StrongPassword123",
  };

  // TEST 1: Registration
  test("should register a new user", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send(validUser);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    expect(response.body.data.user.email).toBe(validUser.email);

    expect(response.body.data.token).toBeDefined();

    expect(response.body.data.user.password).toBeUndefined();

    const savedUser = await User.findOne({
      email: validUser.email,
    }).select("+password");

    expect(savedUser).not.toBeNull();

    expect(savedUser.password).not.toBe(validUser.password);
  });

  // TEST 2: Duplicate registration
  test("should reject duplicate email registration", async () => {
    await request(app).post("/api/auth/register").send(validUser);

    const response = await request(app)
      .post("/api/auth/register")
      .send(validUser);

    expect(response.status).toBe(409);
  });

  // TEST 3: Invalid registration
  test("should reject invalid registration data", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "A",
      email: "invalid-email",
      password: "123",
    });

    expect(response.status).toBe(400);
  });

  // TEST 4: Reject unexpected fields
  test("should reject unauthorized registration fields", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        ...validUser,
        isAdmin: true,
      });

    expect(response.status).toBe(400);
  });

  // TEST 5: Login
  test("should login with correct credentials", async () => {
    await request(app).post("/api/auth/register").send(validUser);

    const response = await request(app).post("/api/auth/login").send({
      email: validUser.email,
      password: validUser.password,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.token).toBeDefined();
  });

  // TEST 6: Incorrect password
  test("should reject incorrect password", async () => {
    await request(app).post("/api/auth/register").send(validUser);

    const response = await request(app).post("/api/auth/login").send({
      email: validUser.email,
      password: "WrongPassword123",
    });

    expect(response.status).toBe(401);
  });

  // TEST 7: Protected endpoint
  test("should reject access without JWT", async () => {
    const response = await request(app).get("/api/auth/me");

    expect(response.status).toBe(401);
  });

  // TEST 8: Access with valid JWT
  test("should return current user with valid JWT", async () => {
    const registration = await request(app)
      .post("/api/auth/register")
      .send(validUser);

    const token = registration.body.data.token;

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);

    expect(response.body.data.user.email).toBe(validUser.email);
  });

  // TEST 9: Invalid token
  test("should reject invalid JWT", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer invalid.token.value");

    expect(response.status).toBe(401);
  });

  // TEST 10: Inactive account

  test("should reject inactive accounts", async () => {
    const uniqueUser = {
      name: "Inactive User",
      email: `inactive-${Date.now()}@example.com`,
      password: "StrongPassword123",
    };

    const registration = await request(app)
      .post("/api/auth/register")
      .send(uniqueUser);

    expect(registration.status).toBe(201);

    const token = registration.body.data.token;

    await User.updateOne(
      { email: uniqueUser.email },
      { $set: { isActive: false } },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);

    expect(response.body.success).toBe(false);
  });
});
