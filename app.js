const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Helper: Convert incoming gender ("male"/"female" or 0/1) into 0 or 1 for PostgreSQL
function parseGender(input) {
  if (input === 0 || input === "0") return 0;
  if (input === 1 || input === "1") return 1;

  if (typeof input === "string") {
    const normalized = input.trim().toLowerCase();
    if (normalized === "male") return 0;
    if (normalized === "female") return 1;
  }

  return null; // Invalid gender
}

// Helper: Convert stored 0 or 1 from PostgreSQL back into "male" or "female"
function formatGender(code) {
  return code === 0 ? "male" : "female";
}

// POST /users -> Register a new user
app.post("/users", async (req, res) => {
  try {
    const { name, email, password, gender } = req.body;

    // 1. Validate required fields
    if (!name || !email || !password || gender === undefined || gender === null) {
      return res.status(400).json({
        error: "All fields (name, email, password, gender) are required",
      });
    }

    // 2. Validate and translate gender to 0 or 1
    const genderCode = parseGender(gender);
    if (genderCode === null) {
      return res.status(400).json({
        error: "Gender must be 'male' (0) or 'female' (1)",
      });
    }

    // 3. Insert user into PostgreSQL using parameterized placeholders ($1, $2, $3, $4)
    const query = `
      INSERT INTO users (name, email, password, gender)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, email, gender, created_at;
    `;
    const values = [name.trim(), email.trim().toLowerCase(), password, genderCode];

    const result = await pool.query(query, values);
    const createdUser = result.rows[0];

    // 4. Send back 201 Created with gender translated to male/female
    return res.status(201).json({
      message: "User registered successfully",
      user: {
        id: createdUser.id,
        name: createdUser.name,
        email: createdUser.email,
        gender: formatGender(createdUser.gender),
        created_at: createdUser.created_at,
      },
    });
  } catch (err) {
    // PostgreSQL error code 23505 = UNIQUE constraint violation (duplicate email)
    if (err.code === "23505") {
      return res.status(409).json({
        error: "A user with this email already exists",
      });
    }

    console.error("Error registering user:", err);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
});

// GET /users/:id -> Fetch a single user by their ID
app.get("/users/:id", async (req, res) => {
  try {
    // 1. Read the :id placeholder from the URL (e.g., /users/1 -> "1")
    const { id } = req.params;

    // 2. Make sure the ID is a valid positive whole number
    const userId = Number(id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        error: "User ID must be a valid positive number",
      });
    }

    // 3. Search PostgreSQL for the user with that exact ID
    const query = `
      SELECT id, name, email, gender, created_at
      FROM users
      WHERE id = $1;
    `;
    const result = await pool.query(query, [userId]);

    // 4. If PostgreSQL returned 0 rows, that user ID does not exist
    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    const user = result.rows[0];

    // 5. Return 200 OK with gender converted from 0/1 to "male"/"female"
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        gender: formatGender(user.gender),
        created_at: user.created_at,
      },
    });
  } catch (err) {
    console.error("Error fetching user:", err);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
});

module.exports = app;