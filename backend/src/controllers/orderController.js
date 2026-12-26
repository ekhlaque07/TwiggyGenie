
const orderService = require("../services/orderService");

const getUserId = (req) =>
  req.user?._id || req.user?.id || req.user?.userId;

const handleError = (res, error) => {
  return res.status(error.statusCode || 500).json({
    success: false,
    message:
      error.statusCode ? error.message : "Internal server error"
  });
};

const createOrder = async (req, res) => {
  try {
    const order = await orderService.createOrder(
      getUserId(req),
      req.body
    );

    return res.status(201).json({
      success: true,
      message: "Order placed successfully",
      data: order
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const getUserOrders = async (req, res) => {
  try {
    const result = await orderService.getUserOrders(
      getUserId(req),
      req.query
    );

    return res.status(200).json({
      success: true,
      data: result.orders,
      pagination: result.pagination
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const getOrderById = async (req, res) => {
  try {
    const order = await orderService.getOrderById(
      req.params.id,
      getUserId(req)
    );

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    return res.status(200).json({
      success: true,
      data: order
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const cancelOrder = async (req, res) => {
  try {
    const order = await orderService.cancelOrder(
      req.params.id,
      getUserId(req)
    );

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully",
      data: order
    });
  } catch (error) {
    return handleError(res, error);
  }
};

module.exports = {
  createOrder,
  getUserOrders,
  getOrderById,
  cancelOrder
};
