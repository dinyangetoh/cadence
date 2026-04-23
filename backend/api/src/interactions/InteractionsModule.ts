import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { InteractionsController } from "./InteractionsController";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [InteractionsController],
})
export class InteractionsModule {}
