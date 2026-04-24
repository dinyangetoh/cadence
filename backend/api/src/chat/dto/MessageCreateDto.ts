import { IsOptional, IsString, IsUUID, MinLength } from "class-validator";

export class MessageCreateDto {
  @IsUUID()
  thread_id!: string;

  @IsString()
  @MinLength(1)
  text!: string;

  @IsOptional()
  @IsString()
  idempotency_key?: string | null;
}
