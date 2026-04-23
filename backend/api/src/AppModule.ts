import { MiddlewareConsumer, Module, NestModule, RequestMethod } from "@nestjs/common";

import { GatewayProxyMiddleware } from "./GatewayProxyMiddleware";

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(GatewayProxyMiddleware).forRoutes({
      path: "*",
      method: RequestMethod.ALL,
    });
  }
}
