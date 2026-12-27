
const Order = require("../models/Order");

const TRANSITIONS = {
    pending: "confirmed",
    confirmed: "preparing",
    preparing: "out_for_delivery",
    out_for_delivery: "delivered"
};

let simulatorInterval = null;
let isProcessing = false;

const getIntervalMs = () =>
    Math.max(
        5000,
        Number(process.env.ORDER_SIMULATOR_INTERVAL_MS) || 15000
    );

const processOrderTransitions = async () => {
    if (isProcessing) return;

    isProcessing = true;

    try {
        const cutoff = new Date(Date.now() - getIntervalMs());

        const eligibleOrders = await Order.find({
            status: { $in: Object.keys(TRANSITIONS) },
            updatedAt: { $lte: cutoff }
        })
            .select("_id orderNumber status")
            .limit(100)
            .lean();

        for (const order of eligibleOrders) {
            const nextStatus = TRANSITIONS[order.status];

            if (!nextStatus) continue;

            const updated = await Order.findOneAndUpdate(
                {
                    _id: order._id,
                    status: order.status
                },
                {
                    $set: { status: nextStatus }
                },
                { returnDocument: "after" }
            ).select("orderNumber status");

            if (updated) {
                console.log(
                    `[Order Simulator] ${updated.orderNumber}: ` +
                    `${order.status} -> ${nextStatus}`
                );
            }
        }
    } catch (error) {
        console.error(
            "[Order Simulator] Processing failed:",
            error.message
        );
    } finally {
        isProcessing = false;
    }
};

const startOrderSimulator = () => {
    if (simulatorInterval) return;

    const intervalMs = getIntervalMs();

    console.log(
        `[Order Simulator] Started. Interval: ${intervalMs}ms`
    );

    // Run once immediately, then continue at the configured interval.
    processOrderTransitions();

    simulatorInterval = setInterval(
        processOrderTransitions,
        intervalMs
    );

    simulatorInterval.unref();
};

const stopOrderSimulator = () => {
    if (!simulatorInterval) return;

    clearInterval(simulatorInterval);
    simulatorInterval = null;

    console.log("[Order Simulator] Stopped.");
};

module.exports = {
    startOrderSimulator,
    stopOrderSimulator,
    processOrderTransitions
};
