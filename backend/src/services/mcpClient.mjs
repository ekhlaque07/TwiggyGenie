
import {
    Client
} from "@modelcontextprotocol/client";

import {
    StreamableHTTPClientTransport
} from "@modelcontextprotocol/client";

const MCP_SERVER_URL =
    process.env.MCP_SERVER_URL || "http://127.0.0.1:5001/mcp";

export async function createMcpClient(accessToken) {
    if (!accessToken || typeof accessToken !== "string") {
        throw new Error("Customer authentication token is required.");
    }

    const client = new Client(
        {
            name: "twiggy-genie-gemini-agent",
            version: "1.0.0"
        },
        {
            capabilities: {}
        }
    );

    const transport = new StreamableHTTPClientTransport(
        new URL(MCP_SERVER_URL),
        {
            requestInit: {
                headers: {
                    Authorization: `Bearer ${accessToken}`
                }
            }
        }
    );

    try {
        await client.connect(transport);

        return {
            client,

            async listTools() {
                const result = await client.listTools();
                return result.tools || [];
            },

            async callTool(name, args) {
                return client.callTool({
                    name,
                    arguments: args || {}
                });
            },

            async close() {
                await client.close();
            }
        };

    } catch (error) {
        try {
            await client.close();
        } catch {
            // Preserve the original connection error.
        }

        throw new Error(`MCP connection failed: ${error.message}`);
    }
}
