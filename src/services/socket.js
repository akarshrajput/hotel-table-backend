let io = null;

/**
 * Initialize the socket service with the Socket.io server instance.
 * Called once from server.js after creating the io instance.
 */
function initSocket(socketIo) {
  io = socketIo;
}

/**
 * Get the Socket.io instance.
 */
function getIO() {
  if (!io) {
    throw new Error("Socket.io not initialized");
  }
  return io;
}

/**
 * Emit a new order event to the restaurant's room.
 */
function emitNewOrder(restaurantId, order) {
  if (io) {
    io.to(restaurantId.toString()).emit("new-order", order);
  }
}

/**
 * Emit an order status update to the restaurant's room.
 */
function emitOrderUpdated(restaurantId, orderId, status) {
  if (io) {
    io.to(restaurantId.toString()).emit("order-updated", { orderId, status });
  }
}

module.exports = { initSocket, getIO, emitNewOrder, emitOrderUpdated };
