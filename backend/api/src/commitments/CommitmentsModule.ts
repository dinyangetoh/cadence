import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { CommitmentsController } from "./CommitmentsController";
import { CommitmentsRepository } from "./CommitmentsRepository";
import { CommitmentsService } from "./CommitmentsService";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CommitmentsController],
  providers: [CommitmentsRepository, CommitmentsService],
})
export class CommitmentsModule {}
