# SkillBridge

**Connecting professionals, skills, communities, and opportunities.**

SkillBridge is a full-stack professional networking and collaboration platform that connects individuals, clients, businesses, and teams. Users can showcase their skills through professional profiles and portfolio work, discover other professionals, build meaningful connections, collaborate on projects, participate in communities, and access AI-powered career assistance.

SkillBridge brings professional networking, project collaboration, community engagement, and intelligent career support into one platform.

## Core Features

- **Authentication and Account Management:** Secure user authentication and account management.
- **Professional Profiles:** Create and manage professional profiles to showcase skills, experience, and portfolio work.
- **Professional Discovery:** Discover other professionals and explore potential connections and collaboration opportunities.
- **Connections:** Send, receive, and manage professional connection requests.
- **Posts and Social Engagement:** Share updates, ideas, and professional work through posts, likes, and comments.
- **Project Collaboration:** Create and participate in collaborative projects, connect with potential teammates, and work with other professionals.
- **Communities:** Create communities, discover existing ones, and join groups built around shared interests, industries, and professional skills.
- **AI Career Studio:** AI-powered assistance for improving professional profiles, preparing CVs and résumés, finding relevant jobs and projects, improving written content, exploring skills to develop, and discovering professionals.
- **Notifications:** Stay informed about relevant platform activities and interactions.
- **Media Uploads:** Upload profile images, cover images, and supported post and comment media.

## AI Career Studio

SkillBridge includes an AI-powered Career Studio designed to help users improve their professional presentation, explore opportunities, and make informed career-development decisions.

Powered by Google's Gemini AI, the Career Studio provides assistance through several tasks:

- **Profile Improvement:** Get suggestions for presenting skills, experience, and professional information more effectively.
- **CV / Résumé Assistance:** Get help creating, reviewing, and improving CVs and résumés.
- **Relevant Job Discovery:** Get assistance identifying job opportunities that align with a user's professional background and interests.
- **Project Discovery:** Explore relevant projects and potential collaboration opportunities.
- **Writing Assistance:** Write, refine, and improve professional text and communication.
- **Skill Development:** Explore skills worth developing based on professional interests and career goals.
- **Professional Discovery:** Get assistance identifying professionals relevant to a user's interests and career objectives.

The Career Studio uses relevant profile information and user-provided input to generate contextual suggestions. Users can review the generated recommendations before deciding how to use them. AI-generated suggestions are not automatically published or saved.

**AI privacy:** Relevant profile details and submitted text are sent to Google's Gemini API to process requests. Users are informed about this data handling before submitting information.

## Technology Stack

### Client

- Vite
- React
- TypeScript (strict mode)
- Tailwind CSS v4
- React Router
- TanStack Query
- Axios
- Lucide React

### Server

- Node.js
- Express 5
- TypeScript (strict mode)
- Prisma 7
- PostgreSQL

### AI Integration

- Google Gemini API

### Development Tools

- Git
- GitHub

## Architecture

SkillBridge follows a client-server architecture:

```text
React + TypeScript Client
          |
          | HTTP / REST API
          |
Express + TypeScript Server
          |
          | Prisma ORM
          |
     PostgreSQL
          |
     AI Integration
     Google Gemini
```

The frontend communicates with the backend through REST API endpoints. The backend handles application logic, authentication, data validation, and database operations, while PostgreSQL provides persistent data storage.

AI-powered requests are processed through the Gemini integration to generate contextual career assistance.

There is no mock backend. Persistent application data is stored in PostgreSQL.

## Project Structure

```text
skillbridge/
├── client/        React frontend
├── server/        Express API, Prisma schema and database access
├── docs/          Planning and design documents
├── package.json   Root shortcut scripts
└── README.md
```

## Prerequisites

- Node.js 20.19 or newer
- Git
- PostgreSQL (current stable version)

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/donvictor511-ops/skillbridge.git
cd skillbridge
```

### 2. Create the database and application user

Open `psql` or SQL Shell as the PostgreSQL superuser and run:

```sql
CREATE ROLE skillbridge_app
WITH LOGIN CREATEDB PASSWORD 'choose_a_password';

CREATE DATABASE skillbridge OWNER skillbridge_app;
```

Replace `choose_a_password` with your own database password.

### 3. Configure environment variables

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Configure the appropriate values in the environment files, including the PostgreSQL connection string and required AI provider configuration.

Never commit real environment variables or secrets.

### 4. Install dependencies

```bash
npm --prefix client install
npm --prefix server install
npm run db:generate
```

### 5. Verify the database connection

```bash
npm run db:check
```

Expected output:

```text
Database connection OK
```

### 6. Run the application

Open two terminals in the project root.

Terminal 1:

```bash
npm run dev:server
```

Terminal 2:

```bash
npm run dev:client
```

The development servers run at:

- Client: http://localhost:5173
- API: http://localhost:4000

## Available Scripts

Run these commands from the project root.

| Command                    | Description                          |
| -------------------------- | ------------------------------------ |
| `npm run dev:client`       | Start the React development server   |
| `npm run dev:server`       | Start the Express API                |
| `npm run lint:client`      | Lint the frontend                    |
| `npm run build`            | Build the client and server          |
| `npm run typecheck:server` | Type-check the backend               |
| `npm run check`            | Run linting, builds, and type checks |
| `npm run db:generate`      | Generate the Prisma client           |
| `npm run db:check`         | Verify the database connection       |

## API

The backend exposes a versioned REST API under:

```text
/api/v1
```

The API supports application functionality including authentication, profiles, professional discovery, connections, posts, comments, notifications, and other platform services.

Health-check endpoints:

| Method | Endpoint            | Purpose                     |
| ------ | ------------------- | --------------------------- |
| GET    | `/api/v1/health`    | Check API availability      |
| GET    | `/api/v1/health/db` | Check database connectivity |

Successful responses use a consistent data envelope:

```json
{
  "data": {}
}
```

Errors follow a structured format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Description of the error"
  }
}
```

## Security

- Environment variables protect sensitive configuration and credentials.
- Real secrets are excluded from version control.
- Database access uses a dedicated application database user.
- Authentication and authorization protect applicable application resources.
- Private user data and sensitive API responses use appropriate cache-control policies.
- Input validation and request handling are implemented on the backend.
- AI integrations process submitted information through the configured provider.

## Project Vision

SkillBridge aims to make professional growth more collaborative and accessible.

By combining professional networking, portfolio visibility, project collaboration, communities, and AI-powered career assistance, the platform helps people discover opportunities, exchange knowledge, develop their skills, build teams, and turn their expertise into meaningful work.

---

**Built by Don Victor Okonkwo**

GitHub: https://github.com/donvictor511-ops
