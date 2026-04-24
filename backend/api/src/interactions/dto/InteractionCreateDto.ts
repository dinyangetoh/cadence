import { IsOptional, IsString, IsUUID } from "class-validator";

export class InteractionCreateDto {
  @IsUUID()
  person_id!: string;

  @IsString()
  summary!: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  sentiment?: string | null;
}
