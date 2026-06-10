const express = require("express");
const Order = require("../models/Order");
const MenuItem = require("../models/MenuItem");
const Table = require("../models/Table");
const Restaurant = require("../models/Restaurant");
const { emitNewOrder } = require("../services/socket");

const router = express.Router();

// POST /api/orders — place a new order (public, no auth)
router.post("/", async (req, res) => {
  try {
    const { restaurantId, tableNumber: tableNum, items } = req.body;

    if (!restaurantId || !tableNum || !items || !items.length) {
      return res.status(400).json({
        message: "restaurantId, tableNumber, and items are required",
      });
    }

    // Verify restaurant exists and is active
    const restaurant = await Restaurant.findOne({
      _id: restaurantId,
      isActive: true,
    });
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    // Find table by restaurant + table number
    const table = await Table.findOne({
      restaurantId,
      tableNumber: parseInt(tableNum),
      isActive: true,
    });
    if (!table) {
      return res.status(404).json({ message: "Table not found" });
    }

    // Fetch current prices from DB (never trust client prices)
    const menuItemIds = items.map((i) => i.menuItemId);
    const menuItems = await MenuItem.find({
      _id: { $in: menuItemIds },
      restaurantId,
      isAvailable: true,
    });

    if (menuItems.length !== menuItemIds.length) {
      return res.status(400).json({
        message: "Some items are not available or not found",
      });
    }

    // Build order items with server-side prices
    const menuItemMap = {};
    menuItems.forEach((mi) => {
      menuItemMap[mi._id.toString()] = mi;
    });

    const orderItems = items.map((item) => {
      const mi = menuItemMap[item.menuItemId];
      return {
        menuItemId: mi._id,
        name: mi.name,
        price: mi.price,
        quantity: parseInt(item.quantity) || 1,
      };
    });

    // Calculate total on server
    const totalAmount = orderItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    // Create order
    const order = await Order.create({
      restaurantId,
      tableId: table._id,
      tableNumber: table.tableNumber,
      items: orderItems,
      totalAmount,
      status: "new",
    });

    // Emit socket event to restaurant room
    emitNewOrder(restaurantId, order);

    res.status(201).json(order);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
