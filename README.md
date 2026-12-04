
# Social Development Events Platform - Server

The backend API for the Social Development Events Platform. It handles authentication, event management, database operations, and secure API access.

## Live API

https://social-development-events-server-red.vercel.app

## Frontend Repository

https://github.com/MahabubMabba/social-development-events-client

## Features

- User Authentication
- Email and Password Login
- Google Authentication
- JWT-Based Authentication
- Protected API Routes
- Create Events
- Get All Events
- Get Single Event
- Update Events
- Delete Events
- Join Events
- Manage Joined Events
- MongoDB Database Integration
- CORS Configuration

## Technologies Used

- Node.js
- Express.js
- MongoDB
- Better Auth
- JSON Web Token (JWT)
- JavaScript
- Vercel

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/MahabubMabba/social-development-events-server.git
```

### 2. Navigate to the Project

```bash
cd social-development-events-server
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory.

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
BETTER_AUTH_SECRET=your_better_auth_secret
BETTER_AUTH_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000
JWT_SECRET=your_jwt_secret
```

Add your Google OAuth credentials if Google Authentication is enabled.

Never commit your actual secrets or database credentials to GitHub.

### 5. Run the Server

```bash
npm run dev
```

The backend server will run at:

http://localhost:5000

## API Security

Protected API endpoints use JWT verification middleware to ensure that only authenticated users can access restricted operations.

## Deployment

The backend API is deployed using Vercel.

## Developer

Mahabub Hasan

GitHub: https://github.com/MahabubMabba
