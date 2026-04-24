import { Type } from "class-transformer";
import { IsObject } from "class-validator";

export class ModelOverridesPatchDto {
  @IsObject()
  @Type(() => Object)
  model_overrides!: Record<string, unknown>;
}
