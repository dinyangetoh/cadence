import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { InteractionsController } from "./InteractionsController";
import { InteractionRepository } from "./InteractionRepository";
import { InteractionService } from "./InteractionService";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [InteractionsController],
  providers: [InteractionRepository, InteractionService],
  exports: [InteractionService],
})
export class InteractionsModule {}
