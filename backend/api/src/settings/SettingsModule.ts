import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { SettingsController } from "./SettingsController";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [SettingsController],
})
export class SettingsModule {}
