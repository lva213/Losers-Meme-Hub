import { Router, type IRouter } from "express";
import { GetKeeperStatusResponse } from "@workspace/api-zod";
import { getKeeperHealth } from "../keeper";

const router: IRouter = Router();

router.get("/keeper/status", async (req, res) => {
  try {
    const health = await getKeeperHealth();
    const data = GetKeeperStatusResponse.parse(health);
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "failed to build keeper status");
    res.status(502).json({ error: "Failed to load keeper status" });
  }
});

export default router;
