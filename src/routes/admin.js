const express = require("express");
const bcrypt = require("bcryptjs");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const Restaurant = require("../models/Restaurant");
const Owner = require("../models/Owner");
const Order = require("../models/Order");
const MenuItem = require("../models/MenuItem");
const Table = require("../models/Table");

const router = express.Router();

// All admin routes are protected
router.use(verifyToken, requireAdmin);

// ─── Dashboard Stats ──────────────────────────────────────────
// GET /api/admin/stats
router.get("/stats", async (req, res) => {
  try {
    const totalRestaurants = await Restaurant.countDocuments();
    const totalOwners = await Owner.countDocuments();

    // Today's orders across all restaurants
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const totalOrdersToday = await Order.countDocuments({
      createdAt: { $gte: startOfDay },
    });

    res.json({ totalRestaurants, totalOwners, totalOrdersToday });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// ─── Restaurants CRUD ─────────────────────────────────────────

// GET /api/admin/restaurants
router.get("/restaurants", async (req, res) => {
  try {
    const restaurants = await Restaurant.find()
      .populate("ownerId", "name email")
      .sort({ createdAt: -1 });
    res.json(restaurants);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/admin/restaurants
router.post("/restaurants", async (req, res) => {
  try {
    const { name, slug, description, logoUrl, coverImageUrl, isActive } = req.body;

    if (!name || !slug) {
      return res.status(400).json({ message: "Name and slug are required" });
    }

    const existing = await Restaurant.findOne({ slug });
    if (existing) {
      return res.status(409).json({ message: "Slug already taken" });
    }

    const restaurant = await Restaurant.create({
      name,
      slug,
      description: description || "",
      logoUrl: logoUrl || "",
      coverImageUrl: coverImageUrl || "",
      isActive: isActive !== undefined ? isActive : true,
    });

    res.status(201).json(restaurant);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/admin/restaurants/:id
router.put("/restaurants/:id", async (req, res) => {
  try {
    const { name, slug, description, logoUrl, coverImageUrl, isActive } = req.body;

    // If slug is changing, check uniqueness
    if (slug) {
      const existing = await Restaurant.findOne({
        slug,
        _id: { $ne: req.params.id },
      });
      if (existing) {
        return res.status(409).json({ message: "Slug already taken" });
      }
    }

    const restaurant = await Restaurant.findByIdAndUpdate(
      req.params.id,
      { name, slug, description, logoUrl, coverImageUrl, isActive },
      { new: true, runValidators: true }
    );

    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    res.json(restaurant);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// DELETE /api/admin/restaurants/:id
router.delete("/restaurants/:id", async (req, res) => {
  try {
    const restaurant = await Restaurant.findByIdAndDelete(req.params.id);
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    // Cascade delete related data
    await Owner.deleteMany({ restaurantId: req.params.id });
    await MenuItem.deleteMany({ restaurantId: req.params.id });
    await Table.deleteMany({ restaurantId: req.params.id });
    await Order.deleteMany({ restaurantId: req.params.id });

    res.json({ message: "Restaurant and all related data deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// ─── Owners CRUD ──────────────────────────────────────────────

// GET /api/admin/owners
router.get("/owners", async (req, res) => {
  try {
    const owners = await Owner.find()
      .select("-passwordHash")
      .populate("restaurantId", "name slug")
      .sort({ createdAt: -1 });
    res.json(owners);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/admin/owners
router.post("/owners", async (req, res) => {
  try {
    const { name, email, password, restaurantId } = req.body;

    if (!name || !email || !password || !restaurantId) {
      return res
        .status(400)
        .json({ message: "Name, email, password, and restaurantId are required" });
    }

    const existing = await Owner.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: "Email already in use" });
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const owner = await Owner.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      restaurantId,
    });

    // Update restaurant with ownerId
    restaurant.ownerId = owner._id;
    await restaurant.save();

    res.status(201).json({
      _id: owner._id,
      name: owner.name,
      email: owner.email,
      restaurantId: owner.restaurantId,
      role: owner.role,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/admin/owners/:id
router.put("/owners/:id", async (req, res) => {
  try {
    const { name, email, password, restaurantId } = req.body;
    const updateData = {};

    if (name) updateData.name = name;
    if (email) {
      const existing = await Owner.findOne({
        email: email.toLowerCase(),
        _id: { $ne: req.params.id },
      });
      if (existing) {
        return res.status(409).json({ message: "Email already in use" });
      }
      updateData.email = email.toLowerCase();
    }
    if (password) {
      updateData.passwordHash = await bcrypt.hash(password, 12);
    }
    if (restaurantId) {
      updateData.restaurantId = restaurantId;
    }

    const owner = await Owner.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).select("-passwordHash");

    if (!owner) {
      return res.status(404).json({ message: "Owner not found" });
    }

    res.json(owner);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// DELETE /api/admin/owners/:id
router.delete("/owners/:id", async (req, res) => {
  try {
    const owner = await Owner.findByIdAndDelete(req.params.id);
    if (!owner) {
      return res.status(404).json({ message: "Owner not found" });
    }
    res.json({ message: "Owner deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
