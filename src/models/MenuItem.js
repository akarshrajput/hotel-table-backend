const mongoose = require("mongoose");

const menuItemSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MenuCategory",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    imageUrl: {
      type: String,
      default: "",
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    availableFrom: {
      type: String,
      default: null, // "HH:MM" 24hr format
    },
    availableTo: {
      type: String,
      default: null, // "HH:MM" 24hr format
    },
    prepTime: {
      type: String,
      default: "",
    },
    dietaryPreference: {
      type: String,
      enum: ["", "veg", "non-veg"],
      default: "",
    },
  },
  { timestamps: true }
);

menuItemSchema.index({ restaurantId: 1, categoryId: 1 });

module.exports = mongoose.model("MenuItem", menuItemSchema);
