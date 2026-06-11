const express = require("express");
const Restaurant = require("../models/Restaurant");
const MenuCategory = require("../models/MenuCategory");
const MenuItem = require("../models/MenuItem");

const router = express.Router();

// GET /api/restaurants/check-slug?slug=xxx
router.get("/check-slug", async (req, res) => {
  try {
    const { slug } = req.query;
    if (!slug) {
      return res.status(400).json({ message: "Slug is required" });
    }

    const existing = await Restaurant.findOne({ slug: slug.toLowerCase() });
    res.json({ available: !existing });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/restaurants/:slug — public restaurant info
router.get("/:slug", async (req, res) => {
  try {
    const restaurant = await Restaurant.findOne({
      slug: req.params.slug,
      isActive: true,
    }).select("-ownerId");

    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    res.json(restaurant);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/restaurants/:slug/menu — public menu with time filtering
router.get("/:slug/menu", async (req, res) => {
  try {
    const restaurant = await Restaurant.findOne({
      slug: req.params.slug,
      isActive: true,
    });

    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    // Get categories
    const categories = await MenuCategory.find({
      restaurantId: restaurant._id,
    }).sort({ sortOrder: 1 });

    // Get all available items
    let items = await MenuItem.find({
      restaurantId: restaurant._id,
      isAvailable: true,
    });

    // Filter by current time availability
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    items = items.filter((item) => {
      // If no time restriction, always available
      if (!item.availableFrom && !item.availableTo) return true;

      // Check time window
      if (item.availableFrom && item.availableTo) {
        // Handle overnight ranges (e.g., 22:00 to 04:00)
        if (item.availableFrom > item.availableTo) {
          return currentTime >= item.availableFrom || currentTime <= item.availableTo;
        }
        return currentTime >= item.availableFrom && currentTime <= item.availableTo;
      }

      if (item.availableFrom) return currentTime >= item.availableFrom;
      if (item.availableTo) return currentTime <= item.availableTo;

      return true;
    });

    // Group items by category
    const menuByCategory = categories.map((cat) => ({
      _id: cat._id,
      name: cat.name,
      sortOrder: cat.sortOrder,
      items: items.filter(
        (item) => item.categoryId.toString() === cat._id.toString()
      ),
    }));

    // Only return categories that have items
    const filteredMenu = menuByCategory.filter((cat) => cat.items.length > 0);

    res.json({
      restaurant: {
        _id: restaurant._id,
        name: restaurant.name,
        slug: restaurant.slug,
        description: restaurant.description,
        logoUrl: restaurant.logoUrl,
        coverImageUrl: restaurant.coverImageUrl,
        primaryColor: restaurant.primaryColor,
        rating: restaurant.rating,
        ratingCount: restaurant.ratingCount,
        averagePrepTime: restaurant.averagePrepTime,
      },
      menu: filteredMenu,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
