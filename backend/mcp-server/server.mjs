import dotenv from "dotenv";
import path from "node:path";
import dns from "node:dns";
import mongoose from "mongoose";

import { fileURLToPath } from "node:url";

import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";

import { authenticateMcpRequest } from "./auth.mjs";
import { buildMcpServer } from "./tools.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the existing backend .env file.
dotenv.config({
  path: path.resolve(__dirname, "../.env"),
});

// Match the DNS configuration in the existing backend.
dns.setServers(["1.1.1.1", "8.8.8.8"]);

// Render supplies PORT automatically.
const PORT = Number(process.env.PORT || process.env.MCP_PORT || 5001);

if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error("Invalid MCP server port configuration");
}

// Configure the public Render host.
const app = createMcpExpressApp({
  host: "0.0.0.0",
  allowedHosts: process.env.MCP_ALLOWED_HOSTS
    ? process.env.MCP_ALLOWED_HOSTS.split(",").map((host) => host.trim())
    : undefined,
});

const startMcpServer = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing");
    }

    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MCP MongoDB connection established.");

    // A fresh MCP server instance is created for each request.
    const handler = createMcpHandler(buildMcpServer);

    const nodeHandler = toNodeHandler(handler);

    app.get("/health", (req, res) => {
      res.status(200).json({
        success: true,
        service: "Twiggy Genie MCP Server",
        status: "running",
      });
    });

    app.get("/", (req, res) => {
      res.status(200).json({
        success: true,
        message: "Welcome to Twiggy Genie Commerce API",
        health: "/api/health",
      });
    });

    // All MCP requests require a valid customer JWT.
    app.all("/mcp", authenticateMcpRequest, (req, res) => {
      void nodeHandler(req, res, req.body);
    });

    const httpServer = app.listen(PORT, "0.0.0.0", () => {
      console.log(`Twiggy Genie MCP Server running on port ${PORT}`);
    });

    const shutdown = async (signal) => {
      console.log(`${signal} received. Shutting down MCP server...`);

      httpServer.close(async () => {
        await mongoose.disconnect();
        console.log("MCP server shut down successfully.");
        process.exit(0);
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("MCP server startup failed:", error.message);
    process.exit(1);
  }
};

startMcpServer();
