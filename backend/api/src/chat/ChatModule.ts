import { Module } from "@nestjs/common";

import { AiBackendModule } from "../ai-backend/AiBackendModule";
import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { RedisModule } from "../common/redis/RedisModule";
import { ChatController } from "./ChatController";
import { ChatPendingCommitmentService } from "./ChatPendingCommitmentService";
import { ChatRepository } from "./ChatRepository";
import { ChatRunService } from "./ChatRunService";
import { ChatSseProxyService } from "./ChatSseProxyService";
import { ChatThreadService } from "./ChatThreadService";

@Module({
  imports: [PrismaModule, RedisModule, AuthModule, AiBackendModule],
  controllers: [ChatController],
  providers: [
    ChatRepository,
    ChatThreadService,
    ChatRunService,
    ChatPendingCommitmentService,
    ChatSseProxyService,
  ],
})
export class ChatModule {}
