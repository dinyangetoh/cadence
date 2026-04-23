import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { PeopleController } from "./PeopleController";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [PeopleController],
})
export class PeopleModule {}
