import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { TracesController } from "./TracesController";
import { TracesService } from "./TracesService";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [TracesController],
  providers: [TracesService],
})
export class TracesModule {}
