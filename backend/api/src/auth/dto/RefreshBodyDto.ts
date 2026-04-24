import { IsOptional, IsString } from "class-validator";

export class RefreshBodyDto {
  @IsOptional()
  @IsString()
  refresh_token?: string | null;
}
