import "dotenv/config";
import express from "express";
import db from "./db/db.config.js";
import mainRouter from "./src/api/main.routes.js";

const app = express();

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "http://localhost:5173");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json());
app.use("/api", mainRouter);

async function startServer() {
  try {
    const connection = await db.getConnection();
    connection.release();
    console.log("Database connected");

    app.listen(3888, () => {
      console.log("Server is running on port 3888");
    });
  } catch (err) {
    console.error("Error starting server:", err);
  }
}

startServer();