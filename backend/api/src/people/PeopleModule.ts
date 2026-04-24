import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/AuthModule";
import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { InteractionsModule } from "../interactions/InteractionsModule";
import { PeopleController } from "./PeopleController";
import { PeopleRepository } from "./PeopleRepository";
import { PeopleService } from "./PeopleService";

@Module({
  imports: [PrismaModule, AuthModule, InteractionsModule],
  controllers: [PeopleController],
  providers: [PeopleRepository, PeopleService],
})
export class PeopleModule {}
