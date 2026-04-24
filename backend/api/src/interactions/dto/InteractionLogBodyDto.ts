import { IsOptional, IsString } from "class-validator";

/** Body for logging an interaction when `person_id` comes from the route. */
export class InteractionLogBodyDto {
  @IsString()
  summary!: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  sentiment?: string | null;
}
