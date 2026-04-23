import { Module } from "@nestjs/common";

import { TelegramController } from "./TelegramController";

@Module({
  controllers: [TelegramController],
})
export class TelegramModule {}
