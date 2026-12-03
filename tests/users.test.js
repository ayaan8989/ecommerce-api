const request = require("supertest");
const app = require("../app");
const pool = require("../db");

describe("POST /users Integration Tests", () => {
  const testUser = {
    name: "Integration Test User",
    email: "integration_test_user@example.com",
    password: "testpassword123",
    gender: "male",
  };

  // Clean up test data before and after execution so the database stays clean
  beforeAll(async () => {
    await pool.query("DELETE FROM users WHERE email = $1", [testUser.email]);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM users WHERE email = $1", [testUser.email]);
    await pool.end();
  });

  test("should register a new user, store in PostgreSQL, and return 201", async () => {
    // 1. Send POST /users request without mocking
    const response = await request(app)
      .post("/users")
      .send(testUser)
      .set("Content-Type", "application/json");

    // 2. Verify HTTP response
    expect(response.statusCode).toBe(201);
    expect(response.body.message).toBe("User registered successfully");
    expect(response.body.user).toHaveProperty("id");
    expect(response.body.user.name).toBe(testUser.name);
    expect(response.body.user.email).toBe(testUser.email);
    expect(response.body.user.gender).toBe("male");
    expect(response.body.user).not.toHaveProperty("password");

    // 3. Query real PostgreSQL database directly to confirm persistence
    const dbResult = await pool.query(
      "SELECT id, name, email, password, gender FROM users WHERE email = $1",
      [testUser.email]
    );

    expect(dbResult.rows.length).toBe(1);
    expect(dbResult.rows[0].name).toBe(testUser.name);
    expect(dbResult.rows[0].email).toBe(testUser.email);
    expect(dbResult.rows[0].gender).toBe(0); // "male" stored as 0
  });
});