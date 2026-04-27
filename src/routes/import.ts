import { Router, Request, Response } from "express";
import multer from "multer";
import { runImportPipeline } from "../pipeline/run.js";
import { UnknownBrokerError } from "../errors.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export const importRouter = Router();

/**
 * POST /import
 *
 * Accepts a multipart/form-data request with a single `file` field
 * containing a CSV file exported from a supported broker.
 *
 * Responses:
 *   200 — ParseResult (trades + errors + summary)
 *   400 — Missing file / empty file / wrong file type
 *   422 — Unrecognized broker format
 *   500 — Unexpected server error (generic message, full error logged)
 */
importRouter.post(
  "/",
  upload.single("file"),
  (req: Request, res: Response): void => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }

      const { mimetype, originalname, buffer } = req.file;
      const isCsv =
        mimetype === "text/csv" ||
        mimetype === "application/csv" ||
        (originalname?.toLowerCase().endsWith(".csv") ?? false);

      if (!isCsv) {
        res
          .status(400)
          .json({ error: "Invalid file type — only CSV files are accepted" });
        return;
      }

      const csvText = buffer.toString("utf-8").trim();
      if (csvText.length === 0) {
        res.status(400).json({ error: "File is empty" });
        return;
      }

      const result = runImportPipeline(csvText);
      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof UnknownBrokerError) {
        res.status(422).json({
          error: "Unrecognized broker format",
          headers: err.headers,
        });
        return;
      }

      console.error("[import] Unexpected error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  },
);
