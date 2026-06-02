import { Router, type IRouter } from "express";
import { GetTokenPriceParams, GetTokenPriceResponse } from "@workspace/api-zod";
import { getTokenPriceUsd } from "../lib/token-price";

const router: IRouter = Router();

router.get("/token-price/:address", async (req, res): Promise<void> => {
  const params = GetTokenPriceParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const address = params.data.address.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    res.status(400).json({ error: "Invalid token address" });
    return;
  }

  const price = await getTokenPriceUsd(address);
  if (!price) {
    res
      .status(404)
      .json({ error: "No market price available for this token" });
    return;
  }

  res.json(GetTokenPriceResponse.parse(price));
});

export default router;
