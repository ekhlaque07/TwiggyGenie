
require("dotenv").config();

const app = require("./src/app");
const connectDB = require("./src/config/database");

const {
    startOrderSimulator
} = require("./src/services/orderSimulator");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();

        startOrderSimulator();

        const server = app.listen(PORT, () => {
            console.log(
                `Twiggy Genie API running on port ${PORT}`
            );
        });

        const shutdown = () => {
            console.log("Shutting down Twiggy Genie API...");

            server.close(() => {
                process.exit(0);
            });
        };

        process.on("SIGINT", shutdown);
        process.on("SIGTERM", shutdown);

    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
