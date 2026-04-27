import express from "express";
import { importRouter } from "./routes/import.js";

/**
 * Express application.
 *
 * Deliberately does NOT call app.listen() here — the server module is
 * importable by tests without binding to a port.
 */
export const app = express();

app.use(express.json());
app.use("/import", importRouter);
