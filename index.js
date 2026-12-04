
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import {
  toNodeHandler,
  fromNodeHeaders,
} from "better-auth/node";

dotenv.config();

const app = express();
const router = express.Router();

const isProduction = process.env.NODE_ENV === "production";

const clientURL = process.env.CLIENT_URL;
const backendURL = process.env.BETTER_AUTH_URL;

const allowedOrigins = [
  clientURL,
  "http://localhost:3000",
].filter(Boolean);

// CORS Configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Root API
app.get("/", (req, res) => {
  res.send("Social Development Events Server is Running!");
});

// MongoDB Connection
let client;
let database;
let eventsCollection;
let joinedEventsCollection;
let auth;

let initializationPromise;

async function initializeBackend() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing");
  }

  if (!process.env.BETTER_AUTH_SECRET) {
    throw new Error("BETTER_AUTH_SECRET is missing");
  }

  if (!backendURL || !clientURL) {
    throw new Error("Production URLs are missing");
  }

  if (!client) {
    client = new MongoClient(process.env.MONGODB_URI);
  }

  await client.connect();

  console.log("MongoDB Connected Successfully!");

  database = client.db("socialDevelopmentEvents");

  eventsCollection = database.collection("events");
  joinedEventsCollection = database.collection("joinedEvents");

  await joinedEventsCollection.createIndex(
    { eventId: 1, userEmail: 1 },
    { unique: true }
  );

  // Better Auth Configuration
  auth = betterAuth({
    database: mongodbAdapter(database, { client }),

    emailAndPassword: {
      enabled: true,
    },

    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      },
    },

    account: {
      storeStateStrategy: "cookie",
    },

    secret: process.env.BETTER_AUTH_SECRET,

    baseURL: backendURL,

    trustedOrigins: allowedOrigins,

    advanced: {
      useSecureCookies: isProduction,
    },
  });

  // Better Auth Routes
  router.all(
    /^\/api\/auth\/.*/,
    toNodeHandler(auth)
  );

  // Body and Cookie Middleware
  router.use(express.json());
  router.use(cookieParser());

  // Better Auth Session Verification
  const verifySession = async (req, res, next) => {
    try {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!session) {
        return res.status(401).send({
          message: "Unauthorized access. Please login first.",
        });
      }

      req.user = session.user;

      next();
    } catch (error) {
      console.log("Session Verification Error:", error);

      return res.status(401).send({
        message: "Invalid or expired session",
      });
    }
  };

  // JWT Cookie Options
  const jwtCookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: 60 * 60 * 1000,
    path: "/",
  };

  // JWT Creation API
  router.post("/api/jwt/create", verifySession, async (req, res) => {
    try {
      if (!process.env.JWT_SECRET) {
        return res.status(500).send({
          message: "JWT secret is not configured",
        });
      }

      const token = jwt.sign(
        {
          userId: req.user.id,
          email: req.user.email,
        },
        process.env.JWT_SECRET,
        {
          expiresIn: "1h",
        }
      );

      res.cookie("jwt", token, jwtCookieOptions);

      res.send({
        success: true,
        message: "JWT token generated successfully",
      });
    } catch (error) {
      console.log("JWT Creation Error:", error);

      res.status(500).send({
        message: "Failed to generate JWT token",
      });
    }
  });

  // JWT Verification Middleware
  const verifyJWT = (req, res, next) => {
    try {
      const token = req.cookies?.jwt;

      if (!token) {
        return res.status(401).send({
          message: "Unauthorized access. JWT token not found.",
        });
      }

      if (!process.env.JWT_SECRET) {
        return res.status(500).send({
          message: "JWT secret is not configured",
        });
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      req.user = {
        id: decoded.userId,
        email: decoded.email,
      };

      next();
    } catch (error) {
      console.log("JWT Verification Error:", error.message);

      return res.status(401).send({
        message: "Invalid or expired JWT token",
      });
    }
  };

  // JWT Logout API
  router.post("/api/jwt/logout", (req, res) => {
    res.clearCookie("jwt", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/",
    });

    res.send({
      success: true,
      message: "JWT cookie cleared successfully",
    });
  });

  // Create Event
  router.post("/events", verifyJWT, async (req, res) => {
    try {
      const event = req.body;

      if (
        !event.title ||
        !event.description ||
        !event.eventType ||
        !event.thumbnailUrl ||
        !event.location ||
        !event.eventDate
      ) {
        return res.status(400).send({
          message: "Please provide all required event information",
        });
      }

      const today = new Date().toISOString().split("T")[0];

      if (event.eventDate <= today) {
        return res.status(400).send({
          message: "Event date must be in the future",
        });
      }

      const newEvent = {
        title: event.title,
        description: event.description,
        eventType: event.eventType,
        thumbnailUrl: event.thumbnailUrl,
        location: event.location,
        eventDate: event.eventDate,
        creatorEmail: req.user.email,
      };

      const result = await eventsCollection.insertOne(newEvent);

      res.send(result);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to create event",
      });
    }
  });

  // Get All Events
  router.get("/events", async (req, res) => {
    try {
      const events = await eventsCollection.find().toArray();

      res.send(events);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to get events",
      });
    }
  });

  // Get Single Event
  router.get("/events/:id", async (req, res) => {
    try {
      const id = req.params.id;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          message: "Invalid event ID",
        });
      }

      const event = await eventsCollection.findOne({
        _id: new ObjectId(id),
      });

      if (!event) {
        return res.status(404).send({
          message: "Event not found",
        });
      }

      res.send(event);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to get event",
      });
    }
  });

  // Update Event
  router.patch("/events/:id", verifyJWT, async (req, res) => {
    try {
      const id = req.params.id;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          message: "Invalid event ID",
        });
      }

      const filter = {
        _id: new ObjectId(id),
      };

      const existingEvent = await eventsCollection.findOne(filter);

      if (!existingEvent) {
        return res.status(404).send({
          message: "Event not found",
        });
      }

      if (existingEvent.creatorEmail !== req.user.email) {
        return res.status(403).send({
          message: "You can only update your own events",
        });
      }

      const updatedEventData = {
        title: req.body.title ?? existingEvent.title,
        description: req.body.description ?? existingEvent.description,
        eventType: req.body.eventType ?? existingEvent.eventType,
        thumbnailUrl:
          req.body.thumbnailUrl ?? existingEvent.thumbnailUrl,
        location: req.body.location ?? existingEvent.location,
        eventDate: req.body.eventDate ?? existingEvent.eventDate,
      };

      if (
        !updatedEventData.title ||
        !updatedEventData.description ||
        !updatedEventData.eventType ||
        !updatedEventData.thumbnailUrl ||
        !updatedEventData.location ||
        !updatedEventData.eventDate
      ) {
        return res.status(400).send({
          message: "Please provide all required event information",
        });
      }

      const today = new Date().toISOString().split("T")[0];

      if (updatedEventData.eventDate <= today) {
        return res.status(400).send({
          message: "Event date must be in the future",
        });
      }

      const result = await eventsCollection.updateOne(filter, {
        $set: updatedEventData,
      });

      res.send(result);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to update event",
      });
    }
  });

  // Delete Event
  router.delete("/events/:id", verifyJWT, async (req, res) => {
    try {
      const id = req.params.id;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          message: "Invalid event ID",
        });
      }

      const filter = {
        _id: new ObjectId(id),
      };

      const existingEvent = await eventsCollection.findOne(filter);

      if (!existingEvent) {
        return res.status(404).send({
          message: "Event not found",
        });
      }

      if (existingEvent.creatorEmail !== req.user.email) {
        return res.status(403).send({
          message: "You can only delete your own events",
        });
      }

      const result = await eventsCollection.deleteOne(filter);

      res.send(result);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to delete event",
      });
    }
  });

  // Join Event
  router.post("/joinedEvents", verifyJWT, async (req, res) => {
    try {
      const eventId = req.body.eventId;

      if (!eventId) {
        return res.status(400).send({
          message: "Event ID is required",
        });
      }

      if (!ObjectId.isValid(eventId)) {
        return res.status(400).send({
          message: "Invalid event ID",
        });
      }

      const event = await eventsCollection.findOne({
        _id: new ObjectId(eventId),
      });

      if (!event) {
        return res.status(404).send({
          message: "Event not found",
        });
      }

      const existingJoin = await joinedEventsCollection.findOne({
        eventId: eventId,
        userEmail: req.user.email,
      });

      if (existingJoin) {
        return res.status(409).send({
          message: "You have already joined this event",
        });
      }

      const joinedEvent = {
        eventId: eventId,
        userEmail: req.user.email,
        eventDate: event.eventDate,
        joinedAt: new Date(),
      };

      const result = await joinedEventsCollection.insertOne(joinedEvent);

      res.send(result);
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).send({
          message: "You have already joined this event",
        });
      }

      console.log(error);

      res.status(500).send({
        message: "Failed to join event",
      });
    }
  });

  // Get Joined Events
  router.get("/joinedEvents", verifyJWT, async (req, res) => {
    try {
      const query = {
        userEmail: req.user.email,
      };

      const joinedEvents = await joinedEventsCollection
        .find(query)
        .sort({ eventDate: 1 })
        .toArray();

      const events = await Promise.all(
        joinedEvents.map(async (joinedEvent) => {
          const event = await eventsCollection.findOne({
            _id: new ObjectId(joinedEvent.eventId),
          });

          if (!event) {
            return null;
          }

          return {
            ...event,
            joinedAt: joinedEvent.joinedAt,
          };
        })
      );

      res.send(events.filter(Boolean));
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to get joined events",
      });
    }
  });

  // Get My Events
  router.get("/myEvents", verifyJWT, async (req, res) => {
    try {
      const query = {
        creatorEmail: req.user.email,
      };

      const myEvents = await eventsCollection.find(query).toArray();

      res.send(myEvents);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to get my events",
      });
    }
  });

  // Get Upcoming Events
  router.get("/upcomingEvents", async (req, res) => {
    try {
      const today = new Date().toISOString().split("T")[0];

      const query = {
        eventDate: { $gte: today },
      };

      const limit = parseInt(req.query.limit) || 0;

      let events = eventsCollection.find(query).sort({
        eventDate: 1,
      });

      if (limit > 0) {
        events = events.limit(limit);
      }

      const upcomingEvents = await events.toArray();

      res.send(upcomingEvents);
    } catch (error) {
      console.log(error);

      res.status(500).send({
        message: "Failed to get upcoming events",
      });
    }
  });

  console.log("Better Auth Setup Ready!");
  console.log("Google OAuth Cookie State Ready!");
  console.log("JWT APIs Ready!");
  console.log("Protected APIs Ready!");
}

// Initialize backend once per server instance
function initializeOnce() {
  if (!initializationPromise) {
    initializationPromise = initializeBackend().catch((error) => {
      initializationPromise = null;
      throw error;
    });
  }

  return initializationPromise;
}

// Initialize before API requests
app.use(async (req, res, next) => {
  try {
    await initializeOnce();
    next();
  } catch (error) {
    console.error("Backend Initialization Error:", error);

    res.status(500).send({
      message: "Backend initialization failed",
    });
  }
});

// Register API routes after initialization
app.use(router);

// 404 Handler
app.use((req, res) => {
  res.status(404).send({
    message: "Route not found",
  });
});

// Vercel Serverless Function
export default app;
