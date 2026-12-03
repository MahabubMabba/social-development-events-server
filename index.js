
import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";

dotenv.config();

const app = express();

const port = process.env.PORT;

// Middleware
app.use(cors());
app.use(express.json());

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

    // Create Event API
    app.post("/events", async (req, res) => {
      try {
        const event = req.body;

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

  } catch (error) {
    console.log(error);
  }
}

run();

// Server
app.get("/", (req, res) => {
  res.send("Social Development Events Server is Running!");
});

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
