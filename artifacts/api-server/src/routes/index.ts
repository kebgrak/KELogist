import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import materialsRouter from "./materials";
import productsRouter from "./products";
import bomRouter from "./bom";
import weeksRouter from "./weeks";
import ordersRouter from "./orders";
import inventoryRouter from "./inventory";
import summaryRouter from "./summary";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(materialsRouter);
router.use(productsRouter);
router.use(bomRouter);
router.use(weeksRouter);
router.use(ordersRouter);
router.use(inventoryRouter);
router.use(summaryRouter);

export default router;
