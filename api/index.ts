import express, { type Request, Response, NextFunction } from "express";
import { storage } from "./storage";
import { api as sharedApi } from "@shared/routes";
import { z } from "zod";
import admin from 'firebase-admin';
import path from "path";

const app = express();
app.use(express.json());

if (admin.apps.length === 0) {
  admin.initializeApp({
    databaseURL: "https://betting-at-developers-smc-default-rtdb.firebaseio.com",
  });
}

const db = admin.database();

// Helper to strip out SRL/Esport
function filterSnapshotToReal(raw: any) {
  try {
    let matches: any[] = [];
    if (Array.isArray(raw.matches)) matches = raw.matches.slice();
    else if (raw.data && Array.isArray(raw.data.matches)) matches = raw.data.matches.slice();
    else if (Array.isArray(raw.data)) matches = raw.data.slice();

    const filtered = matches.filter((m: any) => {
      return !(m.is_srl === 1 || m.is_esport === 1);
    });

    if (Array.isArray(raw.matches)) return { ...raw, matches: filtered };
    if (raw.data && Array.isArray(raw.data.matches)) return { ...raw, data: { ...raw.data, matches: filtered } };
    if (Array.isArray(raw.data)) return { ...raw, data: filtered };
    return { ...raw };
  } catch (e) {
    return raw;
  }
}

// Routes
app.get("/api/proxy/virtual-offer", async (_req, res) => {
  try {
    const response = await fetch("https://www.fortebet.ug/api/web/v1/virtual-soccer/offer", {
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json'
      }
    });
    if (!response.ok) return res.status(response.status).json({ message: "Failed to fetch" });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: "Error" });
  }
});

app.get('/api/proxy/betika-live', async (req, res) => {
  try {
    const params = new URLSearchParams(req.query as Record<string, string>);
    const filterReal = params.get('filter') === 'real';
    params.delete('filter');

    const target = `https://live-ug.betika.com/v1/uo/matches?${params.toString()}`;
    const response = await fetch(target, { 
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    let data = await response.json();
    if (filterReal) data = filterSnapshotToReal(data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: "Error" });
  }
});

app.get("/api/matches", async (req, res) => {
  const isLive = req.query.isLive === 'true';
  const league = req.query.league as string;
  const data = await storage.getMatches({ isLive, league });
  res.json(data);
});

app.post("/api/bets", async (req, res) => {
  try {
    const input = sharedApi.bets.create.input.parse(req.body);
    const bet = await storage.createBet(input);
    res.status(201).json(bet);
  } catch (err) {
    res.status(400).json({ message: "Invalid input" });
  }
});

// Root handler for Vercel
export default app;
