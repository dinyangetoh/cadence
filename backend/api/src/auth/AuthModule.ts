import { Module } from "@nestjs/common";

import { PrismaModule } from "../common/libs/prisma/PrismaModule";
import { RedisModule } from "../common/redis/RedisModule";
import { AuthController } from "./AuthController";
import { AuthService } from "./AuthService";
import { CookieAuthService } from "./CookieAuthService";
import { JwtTokenService } from "./JwtTokenService";

@Module({
  imports: [PrismaModule, RedisModule],
  controllers: [AuthController],
  providers: [AuthService, JwtTokenService, CookieAuthService],
  exports: [AuthService, JwtTokenService, CookieAuthService],
})
export class AuthModule {}
