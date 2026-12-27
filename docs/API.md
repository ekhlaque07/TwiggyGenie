# Twiggy Genie API Documentation

This document describes the REST API and MCP interface exposed by Twiggy Genie.

## 1. Base URLs

### Local development

| Service | Base URL |
|---|---|
| Backend REST API | `http://localhost:5000` |
| Backend API prefix | `http://localhost:5000/api` |
| MCP server | `http://localhost:5001/mcp` |

### Production

| Service | URL |
|---|---|
| Backend REST API | `https://twiggygenie-93ew.onrender.com` |
| Backend API prefix | `https://twiggygenie-93ew.onrender.com/api` |
| MCP server | `https://twiggygenie-1-3acn.onrender.com/mcp` |

## 2. General API Information

- Backend framework: Node.js and Express.
- Authentication: JWT Bearer tokens.
- Database: MongoDB with Mongoose.
- Content type for JSON requests: `application/json`.
- Protected routes require a valid authentication token.

### Authentication Header

Protected endpoints use:

```http
Authorization: Bearer <JWT_TOKEN>
```

Do not share JWT tokens or include real credentials in this documentation.

## 3. System Health Endpoints

| Method | Endpoint | Purpose | Authentication |
|---|---|---|---|
| GET | `/` | API welcome response | Not required |
| GET | `/api/health` | Backend health check | Not required |

Verified production health response:

```json
{
  "success": true,
  "message": "Twiggy Genie Commerce API is running"
}
```

## 4. Authentication API

Base path: `/api/auth`

| Method | Endpoint | Purpose | Authentication |
|---|---|---|---|
| POST | `/api/auth/register` | Register a user | Not required |
| POST | `/api/auth/login` | Authenticate a user | Not required |
| GET | `/api/auth/me` | Retrieve the authenticated user's information | Required |

The `/me` endpoint uses JWT authentication. Requests without a valid token are rejected.

## 5. Order API

Base path: `/api/orders`

All documented order routes use authentication middleware.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/orders` | Create an order |
| GET | `/api/orders` | Retrieve the authenticated user's orders |
| GET | `/api/orders/:id` | Retrieve an order by its identifier or supported public order number |
| PATCH | `/api/orders/:id/cancel` | Cancel an order |

The API enforces user authentication for these routes. Order ownership and cancellation rules are handled by the backend.

## 6. Evaluation API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/eval/token` | Generate an evaluation token |

The exact request and response schema should be documented from the implementation before publishing examples.

## 7. Other REST API Route Groups

The Express application also mounts the following route groups:

| Route group | Base path | Documentation status |
|---|---|---|
| Restaurants | `/api/restaurants` | Individual routes to verify |
| Dishes | `/api/dishes` | Individual routes to verify |
| Cart | `/api/cart` | Individual routes to verify |
| AI | `/api/ai` | Individual routes to verify |
| Notifications | `/api/notifications` | Individual routes to verify |

These route groups are included to make the API inventory visible. Their individual methods, authentication requirements, request formats, and responses must be checked against the actual route and controller files.

## 8. MCP Interface

The MCP server exposes its MCP endpoint at:

```text
/mcp
```

Production endpoint:

```text
https://twiggygenie-1-3acn.onrender.com/mcp
```

The following MCP tool names are part of the Twiggy Genie interface. Preserve these names exactly.

| MCP tool | Purpose |
|---|---|
| `search_restaurants` | Search for restaurants |
| `get_menu` | Retrieve a restaurant menu |
| `add_to_cart` | Add items to the cart |
| `view_cart` | View the current cart |
| `preview_order` | Preview an order before placing it |
| `place_order` | Place an order |
| `track_order` | Track an order |
| `cancel_order` | Cancel an order |

### Order Confirmation Requirement

The `place_order` tool requires a valid, unexpired preview confirmation ID. An order must not be placed using an expired or invalid confirmation ID.

### MCP Health Check

The MCP server also exposes:

```http
GET /health
```

Verified production response:

```json
{
  "success": true,
  "service": "Twiggy Genie MCP Server",
  "status": "running"
}
```

## 9. Error Handling and Security

- Protected endpoints require valid JWT authentication.
- Invalid, missing, or inactive-user authentication must not grant access to protected routes.
- Never commit `.env` files, JWT secrets, database credentials, or private API keys.
- Validate user input on the backend.
- Verify order ownership before returning or modifying user orders.
- Validate preview confirmation IDs before order placement.

## 10. Documentation Verification

This document records known route contracts and identifies route groups whose individual endpoints still need source-code verification.

Before treating this document as a complete API reference, verify:

- Every route in the Express route files.
- HTTP methods and authentication middleware.
- Required request parameters and body fields.
- Actual success and error response formats.
- MCP tool input schemas and output formats.

