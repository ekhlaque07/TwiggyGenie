# Twiggy Genie — System Architecture

## 1. Introduction

Twiggy Genie is a full-stack AI-powered food ordering and restaurant discovery platform.

It combines a React frontend, Node.js/Express backend, MongoDB database, and a separate Model Context Protocol (MCP) server.

The architecture separates user interaction, business logic, data persistence, and AI-assisted tool execution.

## 2. High-Level Architecture

```mermaid
flowchart TB
    U[User]

    subgraph Frontend
        UI[React + Vite Application]
        AX[Axios API Client]
    end

    subgraph Backend
        API[Express REST API]
        AUTH[JWT Authentication]
        BL[Business Logic and Services]
        SIM[Order Simulator]
    end

    subgraph Data
        DB[(MongoDB Atlas)]
    end

    subgraph AI
        MCP[MCP Server]
        TOOLS[MCP Tools]
        GENAI[Google GenAI]
    end

    U --> UI
    UI --> AX
    AX --> API
    API --> AUTH
    API --> BL
    BL --> DB
    SIM --> DB
    BL <--> MCP
    MCP --> TOOLS
    TOOLS --> DB
    MCP <--> GENAI
```

## 3. System Components

### 3.1 Frontend

**Technology:** React, JavaScript, Vite.

Responsibilities:

- User interface and navigation.
- User registration and login.
- Restaurant discovery and menu browsing.
- Shopping cart management.
- Order placement and order history.
- Order tracking.
- Communication with the backend through HTTP API requests.
- AI-assisted user interaction where implemented.

The frontend communicates with the backend using the configured API base URL:

```env
VITE_API_URL=http://localhost:5000/api
```

Production frontend:

```text
https://twiggy-genie-orpin-nine.vercel.app
```

### 3.2 Backend API

**Technology:** Node.js, Express.js, Mongoose.

Responsibilities:

- Handle incoming HTTP requests.
- Authenticate and authorize users.
- Validate incoming data.
- Execute business logic.
- Manage restaurant and menu operations.
- Manage shopping cart operations.
- Process order creation and updates.
- Communicate with MongoDB.
- Integrate with the MCP server.
- Provide application health and evaluation endpoints.

Production backend:

```text
https://twiggygenie-93ew.onrender.com
```

Health endpoint:

```text
GET /api/health
```

Required evaluation endpoint:

```text
POST /api/eval/token
```

### 3.3 MongoDB Atlas

MongoDB Atlas provides persistent application data storage.

Mongoose is used for database interaction and schema management.

The database stores the application's persistent entities, including user, restaurant, menu, cart, order, and other implemented application records.

The exact schema definitions should be maintained in sync with the corresponding backend model files.

### 3.4 MCP Server

The MCP server provides a structured tool interface for AI-assisted restaurant discovery and ordering.

Production MCP endpoint:

```text
https://twiggygenie-1-3acn.onrender.com/mcp
```

The MCP server exposes the following required tools:

| Tool | Responsibility |
|---|---|
| `search_restaurants` | Search restaurants |
| `get_menu` | Retrieve restaurant menus |
| `add_to_cart` | Add items to the cart |
| `view_cart` | Retrieve cart contents |
| `preview_order` | Prepare an order preview |
| `place_order` | Submit a confirmed order |
| `track_order` | Retrieve order tracking information |
| `cancel_order` | Request order cancellation |

**Order confirmation requirement**

The `place_order` tool must require a valid and unexpired preview confirmation ID.

This prevents an order from being placed solely on the basis of an unconfirmed preview.

## 4. Communication Flows

### 4.1 Standard API Request

```mermaid
sequenceDiagram
    participant U as User
    participant F as React Frontend
    participant B as Express Backend
    participant D as MongoDB

    U->>F: Perform an action
    F->>B: HTTP API request
    B->>B: Validate request and authenticate
    B->>D: Read or write data
    D-->>B: Database result
    B-->>F: JSON response
    F-->>U: Update interface
```

### 4.2 AI-Assisted Ordering

```mermaid
sequenceDiagram
    participant U as User
    participant AI as AI Assistant
    participant M as MCP Server
    participant D as MongoDB

    U->>AI: Request restaurant or food
    AI->>M: search_restaurants
    M->>D: Search restaurants
    D-->>M: Restaurant results
    M-->>AI: Search results

    AI->>M: get_menu
    M->>D: Retrieve menu
    D-->>M: Menu information
    M-->>AI: Menu results

    AI->>M: add_to_cart
    M->>D: Update cart
    D-->>M: Updated cart
    M-->>AI: Cart result

    AI->>M: preview_order
    M->>D: Prepare order preview
    D-->>M: Preview information
    M-->>AI: Preview and confirmation ID

    U->>AI: Confirm order
    AI->>M: place_order with confirmation ID
    M->>D: Validate confirmation and create order
    D-->>M: Order result
    M-->>AI: Order confirmation
    AI-->>U: Display order result
```

The actual implementation must also enforce authentication, authorization, confirmation expiry, and duplicate-order protection wherever applicable.

## 5. Logical Data Model

The following is the logical entity model. It describes the application's expected domain relationships; verify exact collection names, field names, and cardinalities against the Mongoose schemas before treating it as the definitive database schema.

| Entity | Purpose |
|---|---|
| User | User identity and authentication information |
| Restaurant | Restaurant details |
| Dish/Menu Item | Food items and menu information |
| Cart | User shopping cart |
| Order | Order details and lifecycle |
| Notification | User notifications |
| Evaluation Token | Evaluation-related token functionality, if persisted |

### Logical relationships

```mermaid
erDiagram
    USER ||--o| CART : owns
    USER ||--o{ ORDER : places
    USER ||--o{ NOTIFICATION : receives
    RESTAURANT ||--o{ DISH : offers
    RESTAURANT ||--o{ ORDER : receives
    CART }o--o{ DISH : contains
    ORDER }o--o{ DISH : contains

    USER {
        ObjectId id
    }

    RESTAURANT {
        ObjectId id
    }

    DISH {
        ObjectId id
    }

    CART {
        ObjectId id
        ObjectId user
    }

    ORDER {
        ObjectId id
        ObjectId user
        string orderNumber
    }

    NOTIFICATION {
        ObjectId id
        ObjectId user
    }
```

Note: This is a conceptual diagram, not a replacement for the actual Mongoose schema definitions.

## 6. Authentication and Security

The platform uses JWT-based authentication.

Security responsibilities include:

- Verify authentication tokens on protected operations.
- Enforce user-level authorization.
- Restrict access to users' own carts and orders.
- Store secrets in environment variables.
- Validate incoming API and MCP requests.
- Protect sensitive order operations.
- Require valid preview confirmation before order placement.

The backend and MCP server must use compatible authentication configuration.

## 7. Order Lifecycle

The order workflow follows these conceptual stages:

1. User selects a restaurant.
2. User explores the available menu.
3. User adds items to the cart.
4. User reviews the cart.
5. The system generates an order preview.
6. The user confirms the preview.
7. The system validates the confirmation ID.
8. The order is placed.
9. The user can track the order.
10. Cancellation is handled according to order eligibility.

The exact order statuses and transition rules must match the implemented order model and order simulator.

## 8. Deployment Architecture

| Component | Platform | Address |
|---|---|---|
| Frontend | Vercel | `https://twiggy-genie-orpin-nine.vercel.app` |
| Main backend | Render | `https://twiggygenie-93ew.onrender.com` |
| MCP server | Render | `https://twiggygenie-1-3acn.onrender.com/mcp` |
| Database | MongoDB Atlas | Managed database |

### Environment configuration

Frontend:

```env
VITE_API_URL=https://twiggygenie-93ew.onrender.com/api
```

Main backend:

```env
PORT=5000
MONGODB_URI=