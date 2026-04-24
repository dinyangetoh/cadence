import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { AiBackendModule } from "./ai-backend/AiBackendModule";
import { AuthModule } from "./auth/AuthModule";
import { BriefsModule } from "./briefs/BriefsModule";
import { CalendarModule } from "./calendar/CalendarModule";
import { ChatModule } from "./chat/ChatModule";
import { PrismaModule } from "./common/libs/prisma/PrismaModule";
import { RedisModule } from "./common/redis/RedisModule";
import configuration from "./config/configuration";
import { CommitmentsModule } from "./commitments/CommitmentsModule";
import { HealthModule } from "./health/HealthModule";
import { InteractionsModule } from "./interactions/InteractionsModule";
import { PeopleModule } from "./people/PeopleModule";
import { SettingsModule } from "./settings/SettingsModule";
import { TelegramModule } from "./telegram/TelegramModule";
import { TracesModule } from "./traces/TracesModule";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    PrismaModule,
    RedisModule,
    AiBackendModule,
    AuthModule,
    HealthModule,
    SettingsModule,
    PeopleModule,
    InteractionsModule,
    CommitmentsModule,
    ChatModule,
    BriefsModule,
    CalendarModule,
    TelegramModule,
    TracesModule,
  ],
})
export class AppModule {}
