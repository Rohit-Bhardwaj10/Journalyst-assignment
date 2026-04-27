import { app } from "./server.js";

const PORT = process.env["PORT"] ? parseInt(process.env["PORT"], 10) : 3000;

app.listen(PORT, () => {
  console.log(`[server] Broker CSV Import Service running on port ${PORT}`);
});
