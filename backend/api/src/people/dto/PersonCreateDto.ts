import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
} from "class-validator";

export class PersonCreateDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  relationship_type?: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  contact_cadence_days?: number;

  @IsOptional()
  @IsString()
  last_contact_date?: string | null;

  @IsOptional()
  aum_usd?: string | number | null;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsIn(["green", "amber", "red"])
  risk_level?: "green" | "amber" | "red" | null;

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
