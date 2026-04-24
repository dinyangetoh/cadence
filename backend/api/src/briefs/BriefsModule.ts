import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { BriefsController } from "./BriefsController";
import { BriefsRepository } from "./BriefsRepository";
import { BriefsService } from "./BriefsService";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [BriefsController],
  providers: [BriefsRepository, BriefsService],
})
export class BriefsModule {}
