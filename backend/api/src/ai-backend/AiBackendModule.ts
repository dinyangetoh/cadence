import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { AiBackendService } from "./AiBackendService";

@Module({
  imports: [ConfigModule, HttpModule],
  providers: [AiBackendService],
  exports: [AiBackendService],
})
export class AiBackendModule {}
