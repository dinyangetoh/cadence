import { Module } from "@nestjs/common";

import { AiBackendModule } from "../ai-backend/AiBackendModule";
import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { RedisModule } from "../common/redis/RedisModule";
import { ChatController } from "./ChatController";

@Module({
  imports: [PrismaModule, RedisModule, AuthModule, AiBackendModule],
  controllers: [ChatController],
})
export class ChatModule {}
