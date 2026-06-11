const express = require("express");
const multer = require("multer");
const { verifyToken, requireOwner } = require("../middleware/auth");
const MenuCategory = require("../models/MenuCategory");
const MenuItem = require("../models/MenuItem");
const Table = require("../models/Table");
const Order = require("../models/Order");
const Restaurant = require("../models/Restaurant");
const { uploadImage } = require("../services/supabase");
const { generateQR } = require("../services/qrcode");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// All owner routes are protected
router.use(verifyToken, requireOwner);

// Helper: get restaurantId from JWT
function getRestaurantId(req) {
  return req.user.restaurantId;
}

// ═══════════════════════════════════════════════════════════════
// RESTAURANT SETTINGS
// ═══════════════════════════════════════════════════════════════

router.get("/restaurant", async (req, res) => {
  try {
    const restaurant = await Restaurant.findById(getRestaurantId(req));
    if (!restaurant) {
      return res.status(404).json({ error: "Restaurant not found" });
    }
    res.json({ restaurant });
  } catch (error) {
    console.error("Error fetching restaurant:", error);
    res.status(500).json({ error: "Failed to fetch restaurant" });
  }
});

router.put("/restaurant", upload.fields([
  { name: 'logo', maxCount: 1 },
  { name: 'coverImage', maxCount: 1 }
]), async (req, res) => {
  try {
    const { name, description, primaryColor, rating, ratingCount, averagePrepTime } = req.body;
    const updates = {};
    
    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (primaryColor) updates.primaryColor = primaryColor;
    if (rating !== undefined) updates.rating = Number(rating);
    if (ratingCount !== undefined) updates.ratingCount = Number(ratingCount);
    if (averagePrepTime !== undefined) updates.averagePrepTime = averagePrepTime;

    if (req.files) {
      if (req.files.logo && req.files.logo[0]) {
        updates.logoUrl = await uploadImage(req.files.logo[0]);
      }
      if (req.files.coverImage && req.files.coverImage[0]) {
        updates.coverImageUrl = await uploadImage(req.files.coverImage[0]);
      }
    }

    const restaurant = await Restaurant.findByIdAndUpdate(
      getRestaurantId(req),
      { $set: updates },
      { new: true }
    );

    res.json({ message: "Settings updated successfully", restaurant });
  } catch (error) {
    console.error("Error updating restaurant:", error);
    res.status(500).json({ error: "Failed to update restaurant settings" });
  }
});

// ═══════════════════════════════════════════════════════════════
// MENU CATEGORIES
// ═══════════════════════════════════════════════════════════════

// GET /api/owner/menu/categories
router.get("/menu/categories", async (req, res) => {
  try {
    const categories = await MenuCategory.find({
      restaurantId: getRestaurantId(req),
    }).sort({ sortOrder: 1 });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/owner/menu/categories
router.post("/menu/categories", async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ message: "Category name is required" });
    }

    // Auto-assign sort order (append to end)
    const count = await MenuCategory.countDocuments({
      restaurantId: getRestaurantId(req),
    });

    const category = await MenuCategory.create({
      restaurantId: getRestaurantId(req),
      name,
      sortOrder: count,
    });

    res.status(201).json(category);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/owner/menu/categories/:id
router.put("/menu/categories/:id", async (req, res) => {
  try {
    const { name, sortOrder } = req.body;
    const category = await MenuCategory.findOneAndUpdate(
      { _id: req.params.id, restaurantId: getRestaurantId(req) },
      { name, sortOrder },
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    res.json(category);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/owner/menu/categories/reorder (batch update sort orders)
router.put("/menu/categories/reorder", async (req, res) => {
  try {
    const { orderedIds } = req.body; // Array of category IDs in new order
    if (!orderedIds || !Array.isArray(orderedIds)) {
      return res.status(400).json({ message: "orderedIds array is required" });
    }

    const bulkOps = orderedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id, restaurantId: getRestaurantId(req) },
        update: { sortOrder: index },
      },
    }));

    await MenuCategory.bulkWrite(bulkOps);
    const categories = await MenuCategory.find({
      restaurantId: getRestaurantId(req),
    }).sort({ sortOrder: 1 });

    res.json(categories);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// DELETE /api/owner/menu/categories/:id
router.delete("/menu/categories/:id", async (req, res) => {
  try {
    const itemCount = await MenuItem.countDocuments({
      categoryId: req.params.id,
      restaurantId: getRestaurantId(req),
    });

    if (itemCount > 0) {
      return res.status(400).json({
        message: `Cannot delete category with ${itemCount} items. Remove items first.`,
      });
    }

    const category = await MenuCategory.findOneAndDelete({
      _id: req.params.id,
      restaurantId: getRestaurantId(req),
    });

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    res.json({ message: "Category deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// MENU ITEMS
// ═══════════════════════════════════════════════════════════════

// GET /api/owner/menu/items
router.get("/menu/items", async (req, res) => {
  try {
    const filter = { restaurantId: getRestaurantId(req) };
    if (req.query.categoryId) {
      filter.categoryId = req.query.categoryId;
    }
    const items = await MenuItem.find(filter).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/owner/menu/items
router.post("/menu/items", upload.single("image"), async (req, res) => {
  try {
    const { name, description, price, categoryId, isAvailable, availableFrom, availableTo, prepTime, dietaryPreference } =
      req.body;

    if (!name || !price || !categoryId) {
      return res
        .status(400)
        .json({ message: "Name, price, and categoryId are required" });
    }

    let imageUrl = "";
    if (req.file) {
      const fileName = `${getRestaurantId(req)}/${Date.now()}-${req.file.originalname}`;
      imageUrl = await uploadImage(
        "menu-item-images",
        fileName,
        req.file.buffer,
        req.file.mimetype
      );
    }

    const item = await MenuItem.create({
      restaurantId: getRestaurantId(req),
      categoryId,
      name,
      description: description || "",
      price: parseFloat(price),
      imageUrl,
      isAvailable: isAvailable !== undefined ? isAvailable === "true" || isAvailable === true : true,
      availableFrom: availableFrom || null,
      availableTo: availableTo || null,
      prepTime: prepTime || "",
      dietaryPreference: dietaryPreference || "",
    });

    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PUT /api/owner/menu/items/:id
router.put("/menu/items/:id", upload.single("image"), async (req, res) => {
  try {
    const { name, description, price, categoryId, isAvailable, availableFrom, availableTo, prepTime, dietaryPreference } =
      req.body;

    const updateData = {};
    if (name) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (price) updateData.price = parseFloat(price);
    if (categoryId) updateData.categoryId = categoryId;
    if (isAvailable !== undefined)
      updateData.isAvailable = isAvailable === "true" || isAvailable === true;
    if (availableFrom !== undefined) updateData.availableFrom = availableFrom || null;
    if (availableTo !== undefined) updateData.availableTo = availableTo || null;
    if (prepTime !== undefined) updateData.prepTime = prepTime;
    if (dietaryPreference !== undefined) updateData.dietaryPreference = dietaryPreference;

    if (req.file) {
      const fileName = `${getRestaurantId(req)}/${Date.now()}-${req.file.originalname}`;
      updateData.imageUrl = await uploadImage(
        "menu-item-images",
        fileName,
        req.file.buffer,
        req.file.mimetype
      );
    }

    const item = await MenuItem.findOneAndUpdate(
      { _id: req.params.id, restaurantId: getRestaurantId(req) },
      updateData,
      { new: true, runValidators: true }
    );

    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PATCH /api/owner/menu/items/:id/toggle
router.patch("/menu/items/:id/toggle", async (req, res) => {
  try {
    const item = await MenuItem.findOne({
      _id: req.params.id,
      restaurantId: getRestaurantId(req),
    });

    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    item.isAvailable = !item.isAvailable;
    await item.save();

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// DELETE /api/owner/menu/items/:id
router.delete("/menu/items/:id", async (req, res) => {
  try {
    const item = await MenuItem.findOneAndDelete({
      _id: req.params.id,
      restaurantId: getRestaurantId(req),
    });

    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    res.json({ message: "Item deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// TABLES
// ═══════════════════════════════════════════════════════════════

// GET /api/owner/tables
router.get("/tables", async (req, res) => {
  try {
    const filter = { restaurantId: getRestaurantId(req) };

    if (req.query.page || req.query.limit) {
      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.max(1, parseInt(req.query.limit) || 20);
      const skip = (page - 1) * limit;

      const total = await Table.countDocuments(filter);
      const tables = await Table.find(filter)
        .sort({ tableNumber: 1 })
        .skip(skip)
        .limit(limit);

      return res.json({
        tables,
        total,
        page,
        pages: Math.ceil(total / limit),
      });
    }

    const tables = await Table.find(filter).sort({ tableNumber: 1 });
    res.json(tables);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/owner/tables
router.post("/tables", async (req, res) => {
  try {
    const { tableNumber } = req.body;

    if (!tableNumber || tableNumber < 1) {
      return res.status(400).json({ message: "Valid table number is required" });
    }

    // Check uniqueness within restaurant
    const existing = await Table.findOne({
      restaurantId: getRestaurantId(req),
      tableNumber,
    });
    if (existing) {
      return res.status(409).json({ message: "Table number already exists" });
    }

    // Generate QR code for this table
    const slug = req.user.slug;
    const menuUrl = `${process.env.BASE_URL}/${slug}/menu/table/${tableNumber}`;
    const qrCodeUrl = await generateQR(menuUrl);

    const table = await Table.create({
      restaurantId: getRestaurantId(req),
      tableNumber,
      qrCodeUrl,
      isActive: true,
    });

    res.status(201).json(table);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// DELETE /api/owner/tables/:id
router.delete("/tables/:id", async (req, res) => {
  try {
    const table = await Table.findOneAndDelete({
      _id: req.params.id,
      restaurantId: getRestaurantId(req),
    });

    if (!table) {
      return res.status(404).json({ message: "Table not found" });
    }

    res.json({ message: "Table deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// ORDERS
// ═══════════════════════════════════════════════════════════════

// GET /api/owner/orders
router.get("/orders", async (req, res) => {
  try {
    const filter = { restaurantId: getRestaurantId(req) };

    // Status filter
    if (req.query.status) {
      filter.status = req.query.status;
    }

    // Table number filter
    if (req.query.tableNumber) {
      filter.tableNumber = parseInt(req.query.tableNumber);
    }

    // Date range filter
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) {
        filter.createdAt.$gte = new Date(req.query.from);
      }
      if (req.query.to) {
        const toDate = new Date(req.query.to);
        toDate.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = toDate;
      }
    }

    // Paginated response
    if (req.query.page || req.query.limit) {
      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.max(1, parseInt(req.query.limit) || 20);
      const skip = (page - 1) * limit;

      const total = await Order.countDocuments(filter);

      const revenueResult = await Order.aggregate([
        { $match: filter },
        { $group: { _id: null, total: { $sum: "$totalAmount" } } }
      ]);
      const totalRevenue = revenueResult[0]?.total || 0;

      const orders = await Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      return res.json({
        orders,
        total,
        totalRevenue,
        page,
        pages: Math.ceil(total / limit),
      });
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/owner/orders/stats
router.get("/orders/stats", async (req, res) => {
  try {
    const restaurantId = getRestaurantId(req);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayOrders = await Order.find({
      restaurantId,
      createdAt: { $gte: startOfDay },
    });

    const todayCount = todayOrders.length;
    const todayRevenue = todayOrders.reduce((sum, o) => sum + o.totalAmount, 0);

    const totalActiveTables = await Table.countDocuments({
      restaurantId,
      isActive: true,
    });

    const occupiedTables = await Order.distinct("tableNumber", {
      restaurantId,
      status: "new",
    });

    const availableTables = Math.max(0, totalActiveTables - occupiedTables.length);

    const menuItemsCount = await MenuItem.countDocuments({ restaurantId });

    // Recent orders (last 10)
    const recentOrders = await Order.find({ restaurantId })
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      todayOrders: todayCount,
      todayRevenue,
      activeTables: availableTables,
      availableTables,
      menuItemsCount,
      recentOrders,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// PATCH /api/owner/orders/:id/status
router.patch("/orders/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ["new", "preparing", "served", "paid"];

    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, restaurantId: getRestaurantId(req) },
      { status },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    // Emit socket event
    const { emitOrderUpdated } = require("../services/socket");
    emitOrderUpdated(getRestaurantId(req), order._id, status);

    res.json(order);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
