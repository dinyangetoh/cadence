import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { BriefsController } from "./BriefsController";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [BriefsController],
})
export class BriefsModule {}
