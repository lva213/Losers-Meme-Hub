import { Router, type IRouter } from "express";
import healthRouter from "./health";
import leaderboardRouter from "./leaderboard";
import tokenPriceRouter from "./token-price";

const router: IRouter = Router();

router.use(healthRouter);
router.use(leaderboardRouter);
router.use(tokenPriceRouter);

export default router;
