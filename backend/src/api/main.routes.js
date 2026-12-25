import express from "express";
import { GoogleGenAI } from "@google/genai";
import db from "../../db/db.config.js";

const router = express.Router();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function getConversationId() {
  const [rows] = await db.query(
    "SELECT id FROM conversations WHERE title = 'Main chat' LIMIT 1"
  );
  if (rows.length > 0) return rows[0].id;
  const [result] = await db.query(
    "INSERT INTO conversations (title) VALUES ('Main chat')"
  );
  return result.insertId;
}

async function getMessage(id) {
  const [rows] = await db.query(
    "SELECT id, role, content, created_at FROM messages WHERE id = ?",
    [id]
  );
  return rows[0];
}

async function askGemini(contents) {
  const models = ["gemini-3.5-flash", "gemini-3.8-flash"];
  let lastError;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({ model, contents });
      return response.text || "I couldn't generate a response.";
    } catch (err) {
      lastError = err;
     console.error("Model failed:", err.message);
    }
  }
  throw lastError;
}

router.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

router.get("/chat/conversations", async (req, res) => {
  try {
    const conversationId = await getConversationId();
    const [rows] = await db.query(
      "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id",
      [conversationId]
    );
    res.json({ success: true, data: { conversations: rows } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/chat/conversations", async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || !question.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Please type a question." });
    }

    const conversationId = await getConversationId();

    const [history] = await db.query(
      "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id",
      [conversationId]
    );
    const contents = history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
    contents.push({ role: "user", parts: [{ text: question }] });

    const reply = await askGemini(contents);

    const [userResult] = await db.query(
      "INSERT INTO messages (conversation_id, role, content) VALUES (?, 'user', ?)",
      [conversationId, question]
    );
    const [assistantResult] = await db.query(
      "INSERT INTO messages (conversation_id, role, content) VALUES (?, 'assistant', ?)",
      [conversationId, reply]
    );

    res.json({
      success: true,
      data: {
        userConversation: await getMessage(userResult.insertId),
        assistantConversation: await getMessage(assistantResult.insertId),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router; 