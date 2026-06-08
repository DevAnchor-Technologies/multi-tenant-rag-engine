import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import companiesRouter from "./companies";
import documentsRouter from "./documents";
import queryRouter from "./query";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(companiesRouter);
router.use(documentsRouter);
router.use(queryRouter);

export default router;
