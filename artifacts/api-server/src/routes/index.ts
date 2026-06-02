import { Router, type IRouter } from "express";
import healthRouter from "./health";
import leaderboardRouter from "./leaderboard";
import keeperRouter from "./keeper";
import tokenPriceRouter from "./token-price";
import locksRouter from "./locks";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(leaderboardRouter);
router.use(keeperRouter);
router.use(tokenPriceRouter);
router.use(locksRouter);
router.use(storageRouter);

export default router;
