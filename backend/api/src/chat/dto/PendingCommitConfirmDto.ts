import { IsBoolean, IsString } from "class-validator";

export class PendingCommitConfirmDto {
  @IsString()
  token!: string;

  @IsBoolean()
  accept!: boolean;
}
