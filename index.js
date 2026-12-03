
import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { toNodeHandler } from "better-auth/node";

dotenv.config();

const app = express();

const port = process.env.PORT || 5000;

// MongoDB Connection
const uri = process.env.MONGODB_URI;

const client = new MongoClient(uri);

async function run() {
  try {
    await client.connect();

    console.log("MongoDB Connected Successfully!");

    // Database
    const database = client.db("socialDevelopmentEvents");

    // Collections
    const eventsCollection = database.collection("events");
    const joinedEventsCollection = database.collection("joinedEvents");

    console.log("Database and Collections Ready!");

    // Better Auth Configuration
    const auth = betterAuth({
      database: mongodbAdapter(database, {
        client
      }),

      emailAndPassword: {
        enabled: true
      },

      secret: process.env.BETTER_AUTH_SECRET,
      baseURL: process.env.BETTER_AUTH_URL
    });

    // CORS Middleware
    app.use(
      cors({
        origin: process.env.CLIENT_URL || "http://localhost:3000",
        credentials: true
      })
    );

    // Better Auth Handler
    // Must be before express.json()
    app.all(/^\/api\/auth\/.*/, toNodeHandler(auth));

    // JSON Middleware
    app.use(express.json());

    // Create Event API
    app.post("/events", async (req, res) => {
      try {
        const event = req.body;

        if (
          !event.title ||
          !event.description ||
          !event.eventType ||
          !event.thumbnailUrl ||
          !event.location ||
          !event.eventDate ||
          !event.creatorEmail
        ) {
          return res.status(400).send({
            message: "Please provide all required event information"
          });
        }

        const today = new Date().toISOString().split("T")[0];

        if (event.eventDate <= today) {
          return res.status(400).send({
            message: "Event date must be in the future"
          });
        }

        const result = await eventsCollection.insertOne(event);

        res.send(result);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to create event"
        });
      }
    });

    // Get All Events API
    app.get("/events", async (req, res) => {
      try {
        const events = await eventsCollection.find().toArray();

        res.send(events);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to get events"
        });
      }
    });

    // Get Single Event API
    app.get("/events/:id", async (req, res) => {
      try {
        const id = req.params.id;

        const query = { _id: new ObjectId(id) };

        const event = await eventsCollection.findOne(query);

        res.send(event);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to get event"
        });
      }
    });

    // Update Event API
    app.patch("/events/:id", async (req, res) => {
      try {
        const id = req.params.id;

        const filter = { _id: new ObjectId(id) };

        const existingEvent = await eventsCollection.findOne(filter);

        if (!existingEvent) {
          return res.status(404).send({
            message: "Event not found"
          });
        }

        const updatedEventData = {
          ...existingEvent,
          ...req.body
        };

        if (
          !updatedEventData.title ||
          !updatedEventData.description ||
          !updatedEventData.eventType ||
          !updatedEventData.thumbnailUrl ||
          !updatedEventData.location ||
          !updatedEventData.eventDate ||
          !updatedEventData.creatorEmail
        ) {
          return res.status(400).send({
            message: "Please provide all required event information"
          });
        }

        const today = new Date().toISOString().split("T")[0];

        if (updatedEventData.eventDate <= today) {
          return res.status(400).send({
            message: "Event date must be in the future"
          });
        }

        const updatedEvent = {
          $set: req.body
        };

        const result = await eventsCollection.updateOne(
          filter,
          updatedEvent
        );

        res.send(result);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to update event"
        });
      }
    });

    // Delete Event API
    app.delete("/events/:id", async (req, res) => {
      try {
        const id = req.params.id;

        const query = { _id: new ObjectId(id) };

        const result = await eventsCollection.deleteOne(query);

        res.send(result);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to delete event"
        });
      }
    });

    // Join Event API
    app.post("/joinedEvents", async (req, res) => {
      try {
        const joinedEvent = req.body;

        if (!joinedEvent.eventId || !joinedEvent.userEmail) {
          return res.status(400).send({
            message: "Event ID and User Email are required"
          });
        }

        const existingJoin = await joinedEventsCollection.findOne({
          eventId: joinedEvent.eventId,
          userEmail: joinedEvent.userEmail
        });

        if (existingJoin) {
          return res.status(409).send({
            message: "You have already joined this event"
          });
        }

        const result = await joinedEventsCollection.insertOne(joinedEvent);

        res.send(result);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to join event"
        });
      }
    });

    // Get Joined Events API
    app.get("/joinedEvents", async (req, res) => {
      try {
        const email = req.query.email;

        const query = { userEmail: email };

        const joinedEvents = await joinedEventsCollection
          .find(query)
          .sort({ eventDate: 1 })
          .toArray();

        res.send(joinedEvents);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to get joined events"
        });
      }
    });

    // Manage Events API
    app.get("/myEvents", async (req, res) => {
      try {
        const email = req.query.email;

        const query = { creatorEmail: email };

        const myEvents = await eventsCollection
          .find(query)
          .toArray();

        res.send(myEvents);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to get my events"
        });
      }
    });

    // Upcoming Events API
    app.get("/upcomingEvents", async (req, res) => {
      try {
        const today = new Date().toISOString().split("T")[0];

        const query = {
          eventDate: { $gte: today }
        };

        const limit = parseInt(req.query.limit) || 0;

        let events = eventsCollection
          .find(query)
          .sort({ eventDate: 1 });

        if (limit > 0) {
          events = events.limit(limit);
        }

        const upcomingEvents = await events.toArray();

        res.send(upcomingEvents);
      } catch (error) {
        console.log(error);
        res.status(500).send({
          message: "Failed to get upcoming events"
        });
      }
    });

    console.log("Better Auth Setup Ready!");
  } catch (error) {
    console.log(error);
    throw error;
  }
}

// Root API
app.get("/", (req, res) => {
  res.send("Social Development Events Server is Running!");
});

// Start Server
run()
  .then(() => {
    app.listen(port, () => {
      console.log(`Server is running on port ${port}`);
    });
  })
  .catch((error) => {
    console.log("Server failed to start:", error);
  });
