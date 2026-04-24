import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";

import { AiBackendModule } from "../ai-backend/AiBackendModule";
import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { RedisModule } from "../common/redis/RedisModule";
import { CalendarConnectionRepository } from "./CalendarConnectionRepository";
import { CalendarController } from "./CalendarController";
import { GoogleCalendarOAuthService } from "./GoogleCalendarOAuthService";

@Module({
  imports: [PrismaModule, RedisModule, AuthModule, AiBackendModule, HttpModule],
  controllers: [CalendarController],
  providers: [CalendarConnectionRepository, GoogleCalendarOAuthService],
})
export class CalendarModule {}
