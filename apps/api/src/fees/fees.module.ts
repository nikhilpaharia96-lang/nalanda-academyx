import { Module } from "@nestjs/common";
import { FeesController } from "./fees.controller";
import { FeesService } from "./fees.service";
import { ConcessionsModule } from "../concessions/concessions.module";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [ConcessionsModule, NotificationsModule],
  controllers: [FeesController],
  providers: [FeesService],
})
export class FeesModule {}
