# Twiggy Genie

An AI-powered food ordering and restaurant discovery platform built with React, Node.js, Express, MongoDB, and the Model Context Protocol (MCP).

## 1. Project Overview

Twiggy Genie is a full-stack commerce application that allows users to discover restaurants, explore menus, manage shopping carts, place orders, and track their orders.

The platform also integrates AI capabilities through an MCP server to support conversational restaurant discovery and ordering workflows.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| AI integration | Google GenAI |
| AI tool integration | Model Context Protocol (MCP) |
| Authentication | JWT |
| Frontend hosting | Vercel |
| Backend hosting | Render |
| Version control | Git, GitHub |

## 3. Project Structure

```text
TwiggyGenie/
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vercel.json
│
├── backend/
│   ├── src/
│   ├── mcp-server/
│   ├── scripts/
│   ├── tests/
│   ├── server.js
│   └── package.json
│
├── docs/
├── evals/
├── README.md
└── ARCHITECTURE.md
```

## 4. Live Deployment

| Component | Deployment |
|---|---|
| Frontend | https://twiggy-genie-orpin-nine.vercel.app |
| Backend API | https://twiggygenie-93ew.onrender.com |
| Backend health | https://twiggygenie-93ew.onrender.com/api/health |
| MCP server | https://twiggygenie-1-3acn.onrender.com |
| MCP endpoint | https://twiggygenie-1-3acn.onrender.com/mcp |

## 5. Local Setup

### Prerequisites

- Node.js and npm
- MongoDB Atlas account or MongoDB instance
- Git
- Google GenAI API credentials if using the corresponding AI functionality

### Clone the repository

```bash
git clone https://github.com/ekhlaque07/TwiggyGenie.git

cd TwiggyGenie
```

### Backend setup

```bash
cd backend

npm install
```

Create a `.env` file using `.env.example` as the reference.

Start the backend:

```bash
npm start
```

Development mode:

```bash
npm run dev
```

### Frontend setup

Open another terminal:

```bash
cd frontend

npm install

npm run dev
```

### MCP server

From the backend directory:

```bash
npm run mcp
```

The MCP server can be tested using the available project scripts:

```bash
npm run mcp:test
npm run mcp:test:orders
npm run mcp:test:security
npm run mcp:test:bridge
```

## 6. Environment Configuration

Never commit real credentials, passwords, database connection strings, or JWT secrets.

### Backend `.env.example`

```env
PORT=5000

MONGODB_URI=your_mongodb_connection_string

JWT_SECRET=replace_with_a_secure_secret

FRONTEND_URL=http://localhost:5173

MCP_SERVER_URL=http://localhost:5001/mcp
```

Additional AI and MCP-specific variables must be documented using the exact names read by the current implementation.

### Frontend environment

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

For production:

```env
VITE_API_URL=https://twiggygenie-93ew.onrender.com/api
```

Do not put private backend credentials in frontend environment variables.

## 7. Features and Implementation Status

The following is the feature inventory to be verified against the current source code before release.

| Feature | Status |
|---|---|
| User authentication | Implemented; production verification required |
| Restaurant discovery | To verify |
| Menu browsing | To verify |
| Shopping cart | To verify |
| Order placement | Implemented; production verification required |
| Order tracking | Implemented; production verification required |
| Order cancellation | To verify |
| AI restaurant discovery | To verify |
| MCP integration | Deployed; end-to-end verification required |
| AI-assisted ordering | To verify |
| Order preview and confirmation | Confirmation ID required by MCP workflow |

Status definitions:

- **Implemented:** Feature exists in the application.
- **Verified:** Feature has passed the relevant tests.
- **Partial:** Some functionality is implemented.
- **Pending:** Not yet implemented.
- **Needs verification:** Implementation status has not been confirmed.

## 8. API and MCP Contracts

### Required API endpoint

The following endpoint name must remain unchanged:

```text
POST /api/eval/token
```

### MCP endpoint

```text
/mcp
```

### Required MCP tool names

The following tool names must be preserved exactly:

| Tool | Purpose |
|---|---|
| `search_restaurants` | Search available restaurants |
| `get_menu` | Retrieve restaurant menu information |
| `add_to_cart` | Add items to the cart |
| `view_cart` | View current cart |
| `preview_order` | Preview an order before confirmation |
| `place_order` | Place a confirmed order |
| `track_order` | Track an existing order |
| `cancel_order` | Cancel an eligible order |

**Order confirmation security:** The `place_order` tool must require a valid, unexpired preview confirmation ID.

These API and MCP contracts must not be renamed or silently changed during implementation.

## 9. Test Login Credentials

Document only credentials specifically created for development or testing.

| Account | Email | Password | Purpose |
|---|---|---|---|
| Test user | [Add verified test email] | [Add test password securely] | User workflow testing |
| Admin | [Add if implemented] | [Add if implemented] | Administrative testing |

Do not publish real user credentials or production passwords.

## 10. Testing

Backend test commands:

```bash
cd backend

npm test

npm run test:auth
npm run test:api
```

AI and MCP evaluation commands:

```bash
npm run evaluate:ai
npm run test:ai-agent
npm run test:ai-order-preparation
npm run test:ai-order-confirmation
```

Record the actual execution date, test result, and failures when running these commands.

## 11. AI Usage Log

Maintain an evidence-based record of AI usage.

| Date | AI component | Model/provider | Purpose | Usage/result |
|---|---|---|---|---|
| [Date] | [Component] | [Provider/model] | [Purpose] | [Actual result] |

Track:
- AI provider and model.
- Number of requests, where measurable.
- Successful and failed requests.
- Token usage, where available.
- Latency and evaluation results, where measured.
- Estimated costs, where available.

Do not report estimated figures as measured usage.

## 12. Security Considerations

- Store secrets in environment variables.
- Use JWT-based authentication.
- Validate user authorization before accessing private resources.
- Protect order operations against unauthorized access.
- Require preview confirmation before MCP order placement.
- Never expose database credentials or signing secrets to the frontend.
- Keep production and development configuration separate.

## 13. Contribution and Development

1. Create a feature branch.
2. Implement changes without breaking existing API and MCP contracts.
3. Run relevant tests.
4. Update documentation.
5. Submit changes through Git.



