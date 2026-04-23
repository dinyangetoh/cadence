import "reflect-metadata";

import { NestFactory } from "@nestjs/core";

import { AppModule } from "./AppModule";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
}

void bootstrap();
