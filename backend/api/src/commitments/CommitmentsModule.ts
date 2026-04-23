import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { CommitmentsController } from "./CommitmentsController";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CommitmentsController],
})
export class CommitmentsModule {}
