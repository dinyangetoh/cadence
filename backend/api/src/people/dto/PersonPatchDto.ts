import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString } from "class-validator";

export class PersonPatchDto {
  @IsOptional()
  @IsString()
  name?: string | null;

  @IsOptional()
  @IsString()
  relationship_type?: string | null;

  @IsOptional()
  @IsString()
  priority?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  contact_cadence_days?: number | null;

  @IsOptional()
  @IsString()
  last_contact_date?: string | null;

  @IsOptional()
  aum_usd?: string | number | null;

  @IsOptional()
  @IsString()
  risk_level?: string | null;

  @IsOptional()
  @IsString()
  life_event_notes?: string | null;

  @IsOptional()
  @IsString()
  cultural_context?: string | null;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsString()
  renewal_date?: string | null;
}
