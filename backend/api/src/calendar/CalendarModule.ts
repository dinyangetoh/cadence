import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";

import { AiBackendModule } from "../ai-backend/AiBackendModule";
import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { RedisModule } from "../common/redis/RedisModule";
import { CalendarController } from "./CalendarController";

@Module({
  imports: [PrismaModule, RedisModule, AuthModule, AiBackendModule, HttpModule],
  controllers: [CalendarController],
})
export class CalendarModule {}
