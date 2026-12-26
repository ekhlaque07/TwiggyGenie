
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import { createMcpClient } from "../src/services/mcpClient.mjs";

dotenv.config();

async function main() {
    let mcp;

    try {
        const {
            JWT_SECRET,
            MCP_TEST_USER_ID
        } = process.env;

        if (!JWT_SECRET || !MCP_TEST_USER_ID) {
            throw new Error(
                "JWT_SECRET or MCP_TEST_USER_ID is missing from .env"
            );
        }

        const token = jwt.sign(
            { sub: MCP_TEST_USER_ID },
            JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: "1h",
                issuer: "twiggy-genie",
                audience: "twiggy-genie-api"
            }
        );

        console.log("================================");
        console.log("TWIGGY GENIE MCP BRIDGE TEST");
        console.log("================================");

        console.log("\n1. Connecting to MCP server...");

        mcp = await createMcpClient(token);

        console.log("PASS: Authenticated MCP connection established.");

        console.log("\n2. Discovering available MCP tools...");

        const tools = await mcp.listTools();

        if (!tools.length) {
            throw new Error("No MCP tools were discovered.");
        }

        for (const tool of tools) {
            console.log(`\nTool: ${tool.name}`);
            console.log(`Description: ${tool.description || "N/A"}`);
            console.log(
                "Input schema:",
                JSON.stringify(tool.inputSchema || {}, null, 2)
            );
        }

        console.log("\n================================");
        console.log(`PASS: Discovered ${tools.length} MCP tools.`);
        console.log("================================");

    } catch (error) {
        console.error("\nMCP BRIDGE TEST FAILED:");
        console.error(error.message);
        process.exitCode = 1;

    } finally {
        if (mcp) {
            await mcp.close();
        }
    }
}

main();
