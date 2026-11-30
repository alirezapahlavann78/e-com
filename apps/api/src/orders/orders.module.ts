import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PaymentsModule } from "../payments/payments.module";
import { OrdersController } from "./orders.controller";
import { MyOrdersController } from "./my-orders.controller";
import { OrdersService } from "./orders.service";

@Module({ imports: [AuditModule, NotificationsModule, PaymentsModule], controllers: [OrdersController, MyOrdersController], providers: [OrdersService], exports: [OrdersService] })
export class OrdersModule {}
