import { IsBoolean, IsUUID } from "class-validator";

export class HitlResumeDto {
  @IsUUID()
  thread_id!: string;

  @IsBoolean()
  resume!: boolean;
}
